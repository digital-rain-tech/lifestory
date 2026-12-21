import { randomUUID } from 'node:crypto'
import { parseBuffer } from 'music-metadata'
import type { Action } from './actions'
import type { Context } from './access'
import { format, parseAudio } from './audio'
import { clipLimit, InputError } from './model'
import { digest, objectKey, writeObject } from './storage'

// Inspect the actual tracks. An MP4 or WebM container can also be audio only.
export async function parseClip(file: File) {
  if (!file.size || file.size > clipLimit)
    throw new InputError('Choose a clip up to 16 MB.')
  const bytes = Buffer.from(await file.arrayBuffer())
  const kind = format(bytes)
  if (kind === 'audio/mp4' || kind === 'audio/webm') {
    const mime = kind === 'audio/mp4' ? 'video/mp4' : 'video/webm'
    try {
      const { format: info } = await parseBuffer(
        bytes,
        { mimeType: mime, size: file.size },
        { skipCovers: true, duration: true },
      )
      const video = info.trackInfo.find((t) => t.video)?.video
      if (
        video &&
        (video.pixelWidth || video.displayWidth) &&
        (video.pixelHeight || video.displayHeight) &&
        (info.duration === undefined || info.duration > 0)
      )
        return { bytes, mime }
    } catch {
      throw new InputError(
        'Could not read this file. Choose an MP4, WebM or audio recording.',
      )
    }
  }
  if (!kind) throw new InputError('Choose an MP4, WebM or audio recording.')
  return parseAudio(file)
}

export async function saveClip(
  { sql, actor }: Context,
  data: Extract<Action, { type: 'clip' | 'editClip' }>,
  file: File | null,
) {
  const album = actor.space
  if (!data.people.length && actor.kind !== 'workplace')
    throw new InputError('Choose at least one person.')
  const people = !data.people.length
    ? []
    : await sql`select id from lifestory.people where album_id=${album} and id in ${sql(data.people)}`
  if (people.length !== data.people.length)
    throw new InputError('Choose people from this album.')
  const id = data.type === 'editClip' ? data.clip : randomUUID()
  const duplicate = new InputError(
    'This clip is already in Stories. Edit its tags to add more people.',
    409,
  )
  if (data.type === 'clip' && !file)
    throw new InputError('Select a recording or video.')
  const media = file ? await parseClip(file) : null
  const checksum = media ? digest(media.bytes) : null
  if (media) {
    if (
      (
        await sql`select id from lifestory.clips where album_id=${album} and sha256=${checksum}`
      ).length
    )
      throw duplicate
    await writeObject(objectKey(album, id, 'clip'), media.bytes, media.mime)
  }
  return sql.begin(async (tx) => {
    if (media) {
      const [created] =
        await tx`insert into lifestory.clips (album_id,id,title,taken,place,chapter_id,mime,sha256,bytes)
        values (${album},${id},${data.title},${data.taken},${data.place},${data.chapter_id},${media.mime},${checksum},${media.bytes.length})
        on conflict (album_id,sha256) do nothing returning id`
      if (!created) throw duplicate
    } else {
      const [changed] =
        await tx`update lifestory.clips set title=${data.title},taken=${data.taken},place=${data.place},chapter_id=${data.chapter_id}
        where album_id=${album} and id=${id} returning id`
      if (!changed) throw new InputError('Clip not found.', 404)
      await tx`delete from lifestory.clip_tags where album_id=${album} and clip_id=${id}`
    }
    if (data.people.length)
      await tx`insert into lifestory.clip_tags ${tx(data.people.map((person_id) => ({ album_id: album, clip_id: id, person_id })))}`
    return { id }
  })
}
