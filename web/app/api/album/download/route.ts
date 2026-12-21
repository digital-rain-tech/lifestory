import type { NextRequest } from 'next/server'
import { denied, withAlbum, type Context } from '@/lib/access'
import { farewellArchive, summary } from '@/lib/farewell'
import { handle, json, privacy } from '@/lib/http'
import { editor } from '@/lib/model'
import { getAlbum, getMedia } from '@/lib/read'

// Each object is bounded by the existing upload limits. The ZIP streams.
export const maxDuration = 800

export const GET = (req: NextRequest) =>
  handle(async () => {
    const space = req.nextUrl.searchParams.get('space')
    function authorized<T>(read: (ctx: Context) => Promise<T>) {
      return withAlbum(req, async (ctx) => {
        if (ctx.actor.space !== space || !editor(ctx.actor.authority))
          throw denied()
        return read(ctx)
      })
    }
    if (req.nextUrl.searchParams.get('summary') === '1') {
      return authorized(async (ctx) => {
        const album = await getAlbum(ctx)
        const [sizes] = await ctx.sql`select
          coalesce((select sum(bytes) from lifestory.photos),0)
          + coalesce((select sum(bytes) from lifestory.clips),0)
          + coalesce((select sum(audio_bytes) from lifestory.stories),0) as total`
        return json(summary(album, Number(sizes.total)))
      })
    }
    const album = await authorized(getAlbum)
    // The response outlives the first transaction. Scope each file separately
    // and withhold the index if membership or contributions change mid-stream.
    const stream = farewellArchive(
      album,
      (kind, id) => authorized(({ sql }) => getMedia(sql, kind, id)),
      async () => {
        const latest = await authorized(getAlbum)
        const contents = ({
          title,
          dedication,
          chapters,
          people,
          photos,
          markers,
          questions,
          stories,
          clips,
        }: typeof album) =>
          JSON.stringify([
            title,
            dedication,
            chapters,
            people,
            photos,
            markers,
            questions,
            stories,
            clips,
          ])
        if (contents(album) !== contents(latest))
          throw new Error('Album changed during download')
      },
    )
    return new Response(stream, {
      headers: {
        ...privacy,
        'Content-Type': 'application/zip',
        'Content-Disposition':
          'attachment; filename="LifeStory-' +
          (album.kind === 'workplace' ? 'Farewell-' : 'Album-') +
          new Date().toISOString().slice(0, 10) +
          '.zip"',
      },
    })
  })
