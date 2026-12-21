import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { NextRequest } from 'next/server'
import { denied, withAlbum } from '@/lib/access'
import { handle, privacy } from '@/lib/http'

export const GET = (req: NextRequest) =>
  handle(async () => {
    await withAlbum(req, async ({ actor }) => {
      if (actor.kind !== 'workplace' || actor.authority === 'viewer')
        throw denied()
    })
    const guide = await readFile(
      join(process.cwd(), 'guides', 'Workplace-farewell.pdf'),
    )
    return new Response(new Uint8Array(guide), {
      headers: {
        ...privacy,
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="Workplace-farewell.pdf"',
      },
    })
  })
