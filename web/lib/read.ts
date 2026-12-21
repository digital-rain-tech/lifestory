import { db, type Tx } from './db'
import type { Context } from './access'
import { type Album, type Invitation, InputError, editor } from './model'
import {
  digest,
  objectKey,
  readObject,
  signedView,
  type Variant,
} from './storage'

type Undo = NonNullable<NonNullable<Album['faceReview']>['undo']> & {
  after_digest: string
}

export function faceVersion(album: Album) {
  return digest(
    JSON.stringify([
      album.id,
      album.people,
      album.markers,
      album.questions
        .filter((q) => q.marker_id)
        .map((q) => [q.id, q.marker_id])
        .sort(),
      album.stories
        .filter((s) => s.marker_id)
        .map((s) => [s.id, s.marker_id])
        .sort(),
    ]),
  )
}

export async function getAlbum({ sql }: Context): Promise<Album> {
  // Build the permitted view in one snapshot. Do not select invitation hashes or storage credentials.
  const [row] = await sql<
    [Album & { last_face_edit: Undo | null }]
  >`select id,title,kind,dedication,
   (select row_to_json(u) from lifestory.actor() u) access,
   (select coalesce(json_agg(a),'[]') from lifestory.my_albums() a) spaces,
   (select coalesce(json_agg(m),'[]') from lifestory.album_members() m) members,
   (select coalesce(json_agg(t),'[]') from
     (select id,title,period,summary from lifestory.chapters order by created_at,id) t) chapters,
   (select coalesce(json_agg(p order by created_at desc,id),'[]') from
    (select id,title,taken,place,caption,case when (select authority from lifestory.actor()) in ('owner','organizer') then source else '' end as source,format,digitized,chapter_id,width,height,created_at,
     coalesce(created_by=(select member from lifestory.actor()),false) mine,
     coalesce((select json_object_agg(h.field,json_build_object('version',h.version,'open',h.kind='alternative')) from
       (select distinct on (r.field) r.field,r.version,r.kind from lifestory.photo_revisions r
        where r.album_id=f.album_id and r.photo_id=f.id order by r.field,r.version desc) h),'{}') heads
     from lifestory.photos f) p) photos,
   (select coalesce(json_agg(p order by name),'[]') from
    (select id,name from lifestory.people) p) people,
   (select coalesce(json_agg(r order by id),'[]') from
    (select id,from_id,to_id,kind from lifestory.relationships) r) relationships,
   (select coalesce(json_agg(c order by created_at desc,id),'[]') from
    (select id,title,mime,created_at,taken,place,chapter_id,
     coalesce(created_by=(select member from lifestory.actor()),false) mine,
     array(select person_id from lifestory.clip_tags t
       where (t.album_id,t.clip_id)=(u.album_id,u.id) order by person_id) people
     from lifestory.clips u) c) clips,
   (select coalesce(json_agg(m order by x,y,id),'[]') from
    (select id,photo_id,person_id,x,y,zoom,pinned,revision,
       array(select e.person_id from lifestory.face_exclusions e
         where (e.album_id,e.marker_id)=(f.album_id,f.id) order by e.person_id) excluded
       from lifestory.markers f) m) markers,
   (select row_to_json(u) from
      (select id,marker_id as marker,operation,after_digest from lifestory.face_undo) u) last_face_edit,
   (select coalesce(json_agg(q order by created_at desc),'[]') from
    (select id,photo_id,marker_id,prompt,expires_at,created_at from lifestory.questions) q) questions,
   (select coalesce(json_agg(s order by created_at desc),'[]') from
    (select t.id,coalesce(t.photo_id,n.photo_id) as photo_id,marker_id,question_id,narrator,body,audio_mime,created_at,
     coalesce(created_by=(select member from lifestory.actor()),false) mine,
     case when n.story_id is not null then json_build_object(
       'version',n.version,'duration_ms',n.duration_ms,'cues',
       (select coalesce(json_agg(c order by at_ms),'[]') from
          (select at_ms,speaker,speaker_id,subject,subject_id from lifestory.voice_cues v
           where (v.album_id,v.story_id)=(n.album_id,n.story_id)) c)) end as voice
     from lifestory.stories t left join lifestory.voice_notes n
       on (t.album_id,t.id)=(n.album_id,n.story_id)) s) stories
  from lifestory.albums`
  if (!row) throw new Error('Missing album')
  const { last_face_edit: last, ...album } = row
  if (album.kind === 'family' && editor(album.access.authority)) {
    const version = faceVersion(album)
    album.faceReview = { version }
    if (last && last.after_digest === version)
      album.faceReview.undo = {
        id: last.id,
        marker: last.marker,
        operation: last.operation,
      }
  } else {
    for (const marker of album.markers) {
      delete marker.excluded
      delete marker.revision
    }
  }
  return album
}
export const unavailable = () =>
  new InputError(
    'This link has expired, was turned off or has already been used. Ask for a new link.',
    410,
  )
export async function getInvitation(token: string) {
  const [row] =
    await db()`select * from lifestory.open_question(${digest(token)})`
  if (!row) throw unavailable()
  const { title, place, taken, prompt, x, y, name } = row
  const [details] =
    await db()`select * from lifestory.question_details(${digest(token)})`
  if (!details) throw unavailable()
  const key = objectKey(row.album_id, row.id, 'preview')
  const image =
    (await signedView(key)) ??
    'data:image/webp;base64,' + (await readObject(key)).toString('base64')
  return {
    title,
    place,
    taken,
    prompt,
    x,
    y,
    name,
    album: details.album,
    kind: details.kind,
    expires: new Date(details.expires_at).toISOString(),
    image,
  } satisfies Invitation & { image: string }
}
async function mediaReference(sql: Tx, kind: Variant, id: string) {
  const [m] =
    kind === 'clip'
      ? await sql`select album_id,sha256,mime from lifestory.clips where id=${id}`
      : kind === 'voice'
        ? await sql`select album_id,audio_sha256 as sha256,audio_mime as mime from lifestory.stories where id=${id} and audio_mime is not null`
        : await sql`select album_id,sha256,mime from lifestory.photos where id=${id}`
  if (!m) throw new InputError('File not found.', 404)
  const full = kind === 'voice' || kind === 'original' || kind === 'clip'
  return {
    key: objectKey(m.album_id, id, kind),
    mime: full ? (m.mime as string) : 'image/webp',
    sha256: full ? (m.sha256 as string) : undefined,
  }
}
async function verifiedMedia(ref: Awaited<ReturnType<typeof mediaReference>>) {
  const bytes = await readObject(ref.key, ref.sha256)
  return { bytes, mime: ref.mime, sha256: ref.sha256 ?? digest(bytes) }
}
export async function getMedia(sql: Tx, kind: Variant, id: string) {
  return verifiedMedia(await mediaReference(sql, kind, id))
}
export async function viewMedia(sql: Tx, kind: Variant, id: string) {
  const ref = await mediaReference(sql, kind, id)
  if (kind !== 'original') {
    const location = await signedView(ref.key)
    if (location) return { location }
  }
  return verifiedMedia(ref)
}
