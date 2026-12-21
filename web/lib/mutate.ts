import { randomBytes, randomUUID } from 'node:crypto'
import { db } from './db'
import { type Context, allowChange, checkAuthor, denied } from './access'
import { InputError } from './model'
import { type Action, type Answer, type Result } from './actions'
import { parseAudio } from './audio'
import { addPhoto } from './photos'
import { changeFacts } from './change-facts'
import { changeFamily } from './change-family'
import { changeFace, lockFaceReview, lockTag } from './change-face'
import { saveClip } from './clips'
import { unavailable } from './read'
import { digest, objectKey, writeObject } from './storage'

type OwnerStory = Extract<Action, { type: 'story' }>
type Target = { photo: string; marker: string | null; question: string | null }

function found<T>(value: T | undefined): T {
  if (!value)
    throw new InputError('This item is no longer here. Refresh the album.', 404)
  return value
}

export async function reply(values: Answer, file: File | null, token: string) {
  if (!file && !values.body)
    throw new InputError('Write a memory or add a recording.')
  const hash = digest(token)
  const [valid] = await db()`select 1 from lifestory.open_question(${hash})`
  if (!valid) throw unavailable()
  const audio = file ? await parseAudio(file) : null
  const id = randomUUID()
  return db().begin(async (sql) => {
    const [row] =
      await sql`select lifestory.reply_once(${hash},${id},${values.narrator},${values.body},${audio?.mime ?? null},${audio?.bytes.length ?? null},${audio ? digest(audio.bytes) : null}) as album`
    if (!row.album) throw unavailable()
    if (audio)
      await writeObject(
        objectKey(row.album, id, 'voice'),
        audio.bytes,
        audio.mime,
      )
  })
}
async function saveStory(
  { sql, actor }: Context,
  values: Answer,
  file: File | null,
  target: Target,
): Promise<Result> {
  if (!file && !values.body)
    throw new InputError('Write a memory or add a recording.')
  const audio = file ? await parseAudio(file) : null
  const id = randomUUID()
  const a = actor.space
  return await sql.begin(async (tx) => {
    const question = target.question
    let photo: string, marker: string | null, q: string | null
    if (question) {
      // Claim a link exactly once. If the upload or insert fails the link stays usable.
      const [row] =
        await tx`update lifestory.questions set invite_hash=null,expires_at=null
      where id=${target.question} and photo_id=${target.photo}
      returning photo_id,marker_id,id`
      if (!row) throw unavailable()
      photo = row.photo_id
      marker = row.marker_id
      q = row.id
    } else {
      const owner = target as OwnerStory
      photo = owner.photo
      marker = owner.marker
      q = null
      found((await tx`select id from lifestory.photos where id=${photo}`)[0])
      if (marker)
        found(
          (
            await tx`select id from lifestory.markers where photo_id=${photo} and id=${marker}`
          )[0],
        )
    }
    await tx`insert into lifestory.stories (album_id,photo_id,id,marker_id,question_id,narrator,body,audio_mime,audio_bytes,audio_sha256)
     values(${a},${photo},${id},${marker},${q},${values.narrator},${values.body},${audio?.mime ?? null},${audio?.bytes.length ?? null},${audio ? digest(audio.bytes) : null})`
    // Hold the photo reference before writing a file if a delete races this reply.
    if (audio)
      await writeObject(objectKey(a, id, 'voice'), audio.bytes, audio.mime)
    return { id }
  })
}

// Family voice notes and workplace messages share the same private media path.
async function saveStandalone(
  { sql, actor }: Context,
  values: Extract<Action, { type: 'message' | 'voice' }>,
  file: File | null,
): Promise<Result> {
  if (values.type === 'voice' && !file)
    throw new InputError('Record a story or choose an audio file.')
  if (!file && !values.body)
    throw new InputError('Write a message or add a recording.')
  const audio = file ? await parseAudio(file) : null
  const id = randomUUID()
  const a = actor.space
  return await sql.begin(async (tx) => {
    await tx`insert into lifestory.stories (album_id,photo_id,id,narrator,body,audio_mime,audio_bytes,audio_sha256)
     values(${a},null,${id},${values.narrator},${values.body},${audio?.mime ?? null},${audio?.bytes.length ?? null},${audio ? digest(audio.bytes) : null})`
    if (values.type === 'voice' && audio) {
      await tx`insert into lifestory.voice_notes (album_id,story_id,duration_ms) values(${a},${id},${audio.durationMs})`
      await tx`insert into lifestory.voice_cues (album_id,story_id,at_ms,speaker,subject) values(${a},${id},0,${values.narrator},${values.subject})`
    }
    if (audio)
      await writeObject(objectKey(a, id, 'voice'), audio.bytes, audio.mime)
    return { id }
  })
}

// withAlbum holds one database transaction across the lock and both changes.
async function saveCredits(
  { sql, actor }: Context,
  data: Extract<Action, { type: 'credits' }>,
) {
  const a = actor.space
  const [current] =
    await sql`select version,duration_ms from lifestory.voice_notes
    where album_id=${a} and story_id=${data.story} for update`
  if (!current || current.version !== data.version)
    throw new InputError(
      'The recording details changed. Reopen the story before saving.',
      409,
    )
  if (
    data.cues.some(
      (c) =>
        c.at_ms > 0 && (!current.duration_ms || c.at_ms >= current.duration_ms),
    )
  )
    throw new InputError('Choose a time inside this recording.')
  if (data.photo)
    found(
      (
        await sql`select id from lifestory.photos where album_id=${a} and id=${data.photo}`
      )[0],
    )
  const ids = [
    ...new Set(
      data.cues
        .flatMap((c) => [c.speaker_id, c.subject_id])
        .filter((id): id is string => !!id),
    ),
  ]
  const names = new Map<string, string>()
  if (ids.length) {
    const people =
      await sql`select id,name from lifestory.people where album_id=${a} and id in ${sql(ids)}`
    for (const p of people) names.set(p.id, p.name)
    if (names.size !== ids.length)
      throw new InputError('Choose a person from this album.', 409)
  }
  const first = data.cues[0]
  const narrator = first.speaker_id
    ? names.get(first.speaker_id)!
    : first.speaker
  await sql`update lifestory.voice_notes set photo_id=${data.photo},version=gen_random_uuid()
    where album_id=${a} and story_id=${data.story}`
  await sql`update lifestory.stories set narrator=${narrator},body=coalesce(${data.body ?? null},body) where album_id=${a} and id=${data.story}`
  await sql`delete from lifestory.voice_cues where album_id=${a} and story_id=${data.story}`
  await sql`insert into lifestory.voice_cues ${sql(data.cues.map((c) => ({ ...c, album_id: a, story_id: data.story })))}`
  return { id: data.story }
}

export async function mutate(
  context: Context,
  data: Action,
  file: File | null,
): Promise<Result> {
  const { sql, actor } = context
  allowChange(actor, data)
  await checkAuthor(context, data)
  if (
    (data.type === 'add' || data.type === 'edit') &&
    data.details.digitized &&
    !['scan', 'rephoto'].includes(data.details.format)
  )
    throw new InputError('Choose a scan or photo of a print for the copy date.')
  if (
    file &&
    data.type !== 'add' &&
    data.type !== 'story' &&
    data.type !== 'message' &&
    data.type !== 'voice' &&
    data.type !== 'clip'
  )
    throw new InputError('Unexpected attachment.')
  switch (data.type) {
    case 'face':
      return changeFace(context, data)
    case 'delete': {
      const [row] =
        await sql`select lifestory.delete_workplace_item(${data.item}, ${data.id}) as removed`
      if (!row.removed) throw denied()
      return {}
    }
    case 'editQuestion': {
      const [row] =
        await sql`select lifestory.edit_workplace_question(${data.question}, ${data.prompt}) as saved`
      if (!row.saved) throw denied()
      return { id: data.question }
    }
    case 'newAlbum': {
      const [row] =
        await sql`select lifestory.new_album(${data.title},${data.kind},${data.dedication}) as id`
      if (!row.id) throw denied()
      return { id: row.id }
    }
    case 'describe': {
      const [row] =
        await sql`select lifestory.describe_album(${data.title},${data.dedication}) as saved`
      if (!row.saved) throw denied()
      return {}
    }
    case 'chapter': {
      const [row] = data.chapter
        ? await sql`update lifestory.chapters set title=${data.title},period=${data.period},summary=${data.summary} where id=${data.chapter} returning id`
        : await sql`insert into lifestory.chapters(album_id,title,period,summary) values(${actor.space},${data.title},${data.period},${data.summary}) returning id`
      return { id: found(row).id }
    }
    case 'invite': {
      const token = randomBytes(32).toString('base64url')
      const [row] =
        await sql`select lifestory.invite_member(${data.label},${data.authority},${digest(token)}) as id`
      if (!row.id) throw denied()
      return { id: row.id, token }
    }
    case 'revoke': {
      const [row] =
        await sql`select lifestory.remove_member(${data.member}) as removed`
      if (!row.removed) throw denied()
      return {}
    }
    case 'clip':
    case 'editClip':
      return saveClip(context, data, file)
    case 'connect':
    case 'person':
    case 'disconnect':
    case 'importTree':
      return changeFamily(context, data)
    case 'add':
      if (!file) throw new InputError('Choose a photo.')
      return addPhoto(sql, Buffer.from(await file.arrayBuffer()), data.details)
    case 'facts':
      return changeFacts(context, data)
    case 'edit': {
      if (actor.kind === 'family')
        throw new InputError(
          'Reopen the photo before editing its details.',
          409,
        )
      const [row] =
        await sql`update lifestory.photos set ${sql(data.details)} where id=${data.photo} returning id`
      return { id: found(row).id }
    }
    case 'tag': {
      const a = actor.space
      const current =
        actor.kind === 'family' && data.marker
          ? await lockTag(context, data.photo, data.marker, data.revision)
          : undefined
      if (actor.kind === 'family' && !current) await lockFaceReview(context)
      return await sql.begin(async (tx) => {
        let person = null
        if (data.name) {
          const [p] =
            await tx`insert into lifestory.people (album_id,name) values(${a},${data.name})
      on conflict (album_id,lower(trim(name))) do update set name=lifestory.people.name returning id`
          person = p.id
        }
        if (current && current.person_id !== person) {
          if (
            current.person_id ||
            (
              await tx`select 1 from lifestory.face_exclusions
            where album_id=${a} and marker_id=${current.id} and person_id=${person}`
            ).length
          )
            throw new InputError('Use Review faces to change this name.', 409)
        }
        const { x, y } = data.point
        const [row] = data.marker
          ? await tx`update lifestory.markers set person_id=${person},x=${x},y=${y},zoom=coalesce(${data.zoom ?? null},zoom) where photo_id=${data.photo} and id=${data.marker} returning id`
          : await tx`insert into lifestory.markers (album_id,photo_id,person_id,x,y,zoom) values (${a},${data.photo},${person},${x},${y},${data.zoom ?? 3.5}) returning id`
        return { id: found(row).id }
      })
    }
    case 'remove': {
      if (actor.kind === 'family') {
        const current = await lockTag(
          context,
          data.photo,
          data.marker,
          data.revision,
        )
        if (current.person_id)
          throw new InputError(
            'Use Review faces to leave this face unnamed first.',
            409,
          )
      }
      const [row] =
        await sql`delete from lifestory.markers where photo_id=${data.photo} and id=${data.marker} returning id`
      return { id: found(row).id }
    }
    case 'rename': {
      if (actor.kind === 'family') await lockFaceReview(context)
      const [row] =
        await sql`update lifestory.people set name=${data.name} where id=${data.person} returning id`
      return { id: found(row).id }
    }
    case 'ask': {
      const a = actor.space
      const [row] =
        await sql`insert into lifestory.questions (album_id,photo_id,marker_id,prompt)
      values(${a},${data.photo},${data.marker},${data.prompt}) returning id`
      return { id: row.id }
    }
    case 'link': {
      const token = data.share
        ? randomBytes(32).toString('base64url')
        : undefined
      const [row] =
        await sql`update lifestory.questions set invite_hash=${token ? digest(token) : null},
    expires_at=${token ? sql`now()+interval '7 days'` : null} where id=${data.question} returning id`
      return { id: found(row).id, token }
    }
    case 'story':
      return saveStory(context, data, file, data)
    case 'voice':
    case 'message':
      return saveStandalone(context, data, file)
    case 'credits':
      return saveCredits(context, data)
    case 'amend': {
      const [row] =
        await sql`update lifestory.stories t set narrator=${data.narrator},body=${data.body} where id=${data.story}
   and not exists (select from lifestory.voice_notes n where (n.album_id,n.story_id)=(t.album_id,t.id))
   and (audio_mime is not null or ${data.body} <> '') returning id`
      if (!row) throw new InputError('A written story can’t be empty.')
      return { id: row.id }
    }
  }
}
