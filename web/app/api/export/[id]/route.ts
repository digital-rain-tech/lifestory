import type { NextRequest } from 'next/server'
import { withAlbum, denied } from '@/lib/access'
import { editor } from '@/lib/model'
import { getMedia } from '@/lib/read'
import { handle, privacy } from '@/lib/http'
import { uuid } from '@/lib/model'
import { photoArchive } from '@/lib/download'
export const GET = (
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) =>
  handle(() =>
    withAlbum(req, async (ctx) => {
      if (!editor(ctx.actor.authority)) throw denied()
      // The ZIP stream outlives this transaction. Recheck membership before
      // fetching each recording and never use the pool's default album.
      const voice = (voiceId: string) =>
        withAlbum(req, async (next) => {
          if (
            !editor(next.actor.authority) ||
            next.actor.space !== ctx.actor.space
          )
            throw denied()
          return getMedia(next.sql, 'voice', voiceId)
        })
      const id = uuid.parse((await params).id)
      return new Response(await photoArchive(ctx, id, voice), {
        headers: {
          ...privacy,
          'Content-Type': 'application/zip',
          'Content-Disposition':
            'attachment; filename="lifestory-' + id + '.zip"',
        },
      })
    }),
  )
