import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { withAlbum, denied } from '@/lib/access'
import { editor } from '@/lib/model'
import { handle, privacy } from '@/lib/http'
import { clipTypes, imageTypes, uuid } from '@/lib/model'
import { getMedia, viewMedia } from '@/lib/read'
import { byteRange } from '@/lib/download'
export const GET = (
  req: NextRequest,
  { params }: { params: Promise<{ kind: string; id: string }> },
) =>
  handle(() =>
    withAlbum(req, async ({ sql, actor }) => {
      const { kind, id } = z
        .object({
          kind: z.enum(['original', 'preview', 'thumbnail', 'voice', 'clip']),
          id: uuid,
        })
        .parse(await params)
      const download =
        kind === 'clip' && req.nextUrl.searchParams.has('download')
      if ((kind === 'original' || download) && !editor(actor.authority))
        throw denied()
      const media = download
        ? await getMedia(sql, kind, id)
        : await viewMedia(sql, kind, id)
      if ('location' in media)
        return new Response(null, {
          status: 307,
          headers: {
            ...privacy,
            Location: media.location,
            'Referrer-Policy': 'no-referrer',
          },
        })
      const { bytes, mime } = media
      const headers = new Headers({
        ...privacy,
        'Content-Type': mime,
        'Accept-Ranges': 'bytes',
      })
      if (download)
        headers.set(
          'Content-Disposition',
          'attachment; filename="clip-' +
            id +
            '.' +
            clipTypes[mime as keyof typeof clipTypes] +
            '"',
        )
      if (kind === 'original')
        headers.set(
          'Content-Disposition',
          'attachment; filename="original-' +
            id +
            '.' +
            imageTypes[mime as keyof typeof imageTypes] +
            '"',
        )
      const part = byteRange(req.headers.get('range'), bytes.length)
      if (part === false) {
        headers.set('Content-Range', 'bytes */' + bytes.length)
        return new Response(null, { headers, status: 416 })
      }
      if (part)
        headers.set(
          'Content-Range',
          'bytes ' + part.start + '-' + part.end + '/' + bytes.length,
        )
      const body = part ? bytes.subarray(part.start, part.end + 1) : bytes
      headers.set('Content-Length', String(body.length))
      // Stream verified bytes, including large originals and full voice tracks.
      // Keep the size and range headers so mobile audio players can seek.
      let offset = 0
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) {
          const chunk = body.subarray(offset, offset + 64 * 1024)
          if (chunk.length) controller.enqueue(chunk)
          offset += chunk.length
          if (offset === body.length) controller.close()
        },
      })
      return new Response(stream, {
        headers,
        status: part ? 206 : 200,
      })
    }),
  )
