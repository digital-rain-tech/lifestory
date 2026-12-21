import { after, type NextRequest } from 'next/server'
import { pendingMedia, clearMedia } from '@/lib/removals'
import { action } from '@/lib/actions'
import { getAlbum } from '@/lib/read'
import { mutate } from '@/lib/mutate'
import { withAlbum } from '@/lib/access'
import { handle, json, readForm } from '@/lib/http'
import { imageLimit } from '@/lib/model'

export const GET = (req: NextRequest) =>
  handle(async () => {
    const { album, jobs } = await withAlbum(req, async (ctx) => ({
      album: await getAlbum(ctx),
      jobs: await pendingMedia(ctx),
    }))
    if (jobs.length)
      after(async () => {
        await clearMedia(req, jobs)
      })
    return json(album)
  })
export const POST = (req: NextRequest) =>
  handle(async () => {
    // Check membership before accepting a file. Release the connection while
    // a phone is still uploading, then recheck access when the write begins.
    await withAlbum(req, async () => undefined)
    const form = await readForm(req, imageLimit)
    const data = action.parse(form.data)
    const { result, jobs } = await withAlbum(req, async (ctx) => {
      const result = await mutate(ctx, data, form.file)
      const jobs = await pendingMedia(
        ctx,
        data.type === 'delete' ? data.id : undefined,
      )
      return { result, jobs }
    })
    if (!(await clearMedia(req, jobs))) result.cleanupPending = true
    return json(result, 201)
  })
