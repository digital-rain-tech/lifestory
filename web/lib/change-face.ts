import { z } from 'zod'
import { denied, type Context } from './access'
import type { Action } from './actions'
import { previewFace, type FaceState } from './face-review'
import { editor, InputError, uuid, type Marker } from './model'
import { getAlbum } from './read'

const previous = z
  .array(
    z.strictObject({
      id: uuid,
      person_id: uuid.nullable(),
      pinned: z.boolean(),
      excluded: z.array(uuid),
    }),
  )
  .min(1)
  .max(2)
const stale = () =>
  new InputError('The album changed. Reopen it and check the face again.', 409)

// The outer withAlbum transaction keeps the lock through the final read and write.
export async function lockFaceReview({ sql, actor }: Context) {
  await sql`select pg_advisory_xact_lock(hashtextextended(${actor.space}::text, 16971))`
}
export async function lockTag(
  ctx: Context,
  photo: string,
  id: string,
  revision?: number,
) {
  await lockFaceReview(ctx)
  const { sql, actor } = ctx
  const [face] = await sql<
    Marker[]
  >`select id,person_id,revision from lifestory.markers
    where album_id=${actor.space} and photo_id=${photo} and id=${id} for update`
  if (!face || face.revision !== revision) throw stale()
  return face
}
async function apply(ctx: Context, values: FaceState[]) {
  const { sql, actor } = ctx
  // Release a previous pin before setting the next one. The unique index is immediate.
  for (const next of [...values].sort(
    (a, b) => Number(a.pinned) - Number(b.pinned),
  )) {
    const [updated] =
      await sql`update lifestory.markers set person_id=${next.person_id},pinned=${next.pinned}
        where album_id=${actor.space} and id=${next.id} returning id`
    if (!updated) throw stale()
    await sql`delete from lifestory.face_exclusions where album_id=${actor.space} and marker_id=${next.id}`
    if (next.excluded.length)
      await sql`insert into lifestory.face_exclusions ${sql(
        next.excluded.map((person_id) => ({
          album_id: actor.space,
          marker_id: next.id,
          person_id,
        })),
      )}`
  }
}

export async function changeFace(
  ctx: Context,
  data: Extract<Action, { type: 'face' }>,
) {
  const { sql, actor } = ctx
  if (actor.kind !== 'family' || !editor(actor.authority)) throw denied()
  await lockFaceReview(ctx)
  const { decision } = data
  // All operations on the undo slot share the album lock. Its rows are
  // replaced rather than updated, and the app has no UPDATE grant on them.
  const [last] = await sql`select id,marker_id,previous from lifestory.face_undo
    where album_id=${actor.space}`
  const marker = decision.kind === 'undo' ? last?.marker_id : decision.marker
  if (!marker) throw stale()
  // Row lock conflicts with a new question or reply's foreign key check.
  const [locked] = await sql`select id from lifestory.markers
    where album_id=${actor.space} and id=${marker} for update`
  if (!locked) throw stale()
  const album = await getAlbum(ctx)
  if (!album.faceReview || album.faceReview.version !== data.version)
    throw stale()
  if (decision.kind === 'undo') {
    if (
      !last ||
      last.id !== decision.id ||
      album.faceReview.undo?.id !== decision.id
    )
      throw stale()
    await apply(ctx, previous.parse(last.previous))
    await sql`delete from lifestory.face_undo where album_id=${actor.space} and id=${last.id}`
    return { id: marker }
  }
  const change = previewFace(album, decision)
  await apply(ctx, change.after)
  const saved = await getAlbum(ctx)
  if (!saved.faceReview) throw stale()
  await sql`delete from lifestory.face_undo where album_id=${actor.space}`
  await sql`insert into lifestory.face_undo
    (album_id,marker_id,actor_id,operation,previous,after_digest)
    values(${actor.space},${marker},${actor.member},${decision.kind},${sql.json(change.before)},${saved.faceReview.version})`
  return { id: marker }
}
