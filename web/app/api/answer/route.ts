import type { NextRequest } from 'next/server'
import { answer } from '@/lib/actions'
import { getInvitation, unavailable } from '@/lib/read'
import { reply } from '@/lib/mutate'
import { handle, json, checkOrigin, readForm } from '@/lib/http'
import { audioLimit } from '@/lib/model'

function token(req: NextRequest) {
  checkOrigin(req)
  const match = /^Bearer ([\w-]{43})$/.exec(
    req.headers.get('authorization') || '',
  )
  if (!match) throw unavailable()
  return match[1]
}
export const GET = (req: NextRequest) =>
  handle(async () => json(await getInvitation(token(req))))
export const POST = (req: NextRequest) =>
  handle(async () => {
    const key = token(req)
    const form = await readForm(req, audioLimit)
    await reply(answer.parse(form.data), form.file, key)
    return json({ ok: true }, 201)
  })
