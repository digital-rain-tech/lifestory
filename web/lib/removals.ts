import type { NextRequest } from 'next/server'
import { withAlbum, type Context } from './access'
import { objectKey, removeObject } from './storage'

const variants = {
  photo: ['original', 'preview', 'thumbnail'],
  story: ['voice'],
  clip: ['clip'],
} as const

type Job = { album_id: string; item_id: string; kind: keyof typeof variants }

// The same transaction as the change chooses jobs for this workplace only.
export async function pendingMedia(
  { sql, actor }: Context,
  first?: string,
): Promise<Job[]> {
  if (actor.kind !== 'workplace' || actor.authority === 'viewer') return []
  return sql<Job[]>`select album_id,item_id,kind from lifestory.removed_media
    where album_id=${actor.space} order by (item_id=${first ?? null}) desc,removed_at limit 4`
}

// Run only after commit. Multiple requests can safely retry the same keys.
// Leave interrupted or incomplete deletions queued for the next visit.
export async function clearMedia(req: NextRequest, jobs: Job[]) {
  if (!jobs.length) return true
  const results = await Promise.all(
    jobs.map(async (job) => {
      const files = await Promise.allSettled(
        variants[job.kind].map((variant) =>
          removeObject(objectKey(job.album_id, job.item_id, variant)),
        ),
      )
      return files.every((file) => file.status === 'fulfilled')
    }),
  )
  const done = jobs.filter((_, i) => results[i])
  if (done.length) {
    try {
      await withAlbum(req, async ({ sql, actor }) => {
        for (const job of done) {
          if (actor.space !== job.album_id) throw Error('Album changed')
          await sql`delete from lifestory.removed_media
            where album_id=${job.album_id} and item_id=${job.item_id} and kind=${job.kind}`
        }
      })
    } catch {
      console.error('Private media cleanup acknowledgement deferred')
      return false
    }
  }
  if (done.length !== jobs.length)
    console.error('Private media cleanup deferred')
  return done.length === jobs.length
}
