import type { NextRequest } from 'next/server'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import {
  cookieName,
  issueSession,
  memberCode,
  memberDevice,
  origin,
  sessionLife,
  validCode,
  validSession,
} from '@/lib/auth'
import { checkOrigin, handle, json, size } from '@/lib/http'
import { InputError } from '@/lib/model'
import { db } from '@/lib/db'
import { digest } from '@/lib/storage'
import { unavailable } from '@/lib/read'

const request = z.union([
  z.strictObject({ code: z.string().trim().max(48) }),
  z.strictObject({ invite: z.string().regex(/^[\w-]{43}$/) }),
  z.strictObject({ signOut: z.literal(true) }),
])

export const GET = (req: NextRequest) =>
  handle(async () => {
    checkOrigin(req)
    const token = /^Bearer ([\w-]{43})$/.exec(
      req.headers.get('authorization') ?? '',
    )?.[1]
    if (!token) throw unavailable()
    const [row] =
      await db()`select * from lifestory.inspect_invite(${digest(token)})`
    if (!row) throw unavailable()
    return json(row)
  })

export const POST = (req: NextRequest) =>
  handle(async () => {
    checkOrigin(req)
    size(req, 512)
    const data = request.parse(await req.json())
    const current = req.cookies.get(cookieName())?.value
    const existing = memberDevice(current)
    let value = '',
      returnCode: string | undefined
    if ('signOut' in data) {
      if (existing)
        await db()`select lifestory.close_device(${digest(existing)})`
    } else if ('code' in data && validCode(data.code)) {
      value = issueSession()
    } else {
      const accepting = 'invite' in data
      const secret = accepting ? data.invite : memberCode(data.code)
      const invalid = () =>
        new InputError(
          'That code is invalid or expired. Get a new code and try again.',
          401,
        )
      if (!secret) throw invalid()
      if (accepting && (validSession(current) || existing))
        throw new InputError(
          'Sign out of the open album before accepting this invitation.',
          409,
        )
      const device = randomBytes(32).toString('base64url')
      const code = accepting ? randomBytes(32).toString('base64url') : null
      const [result] =
        await db()`select lifestory.open_device(${digest(secret)},${code ? digest(code) : null},${digest(device)}) as opened`
      if (!result.opened) throw accepting ? unavailable() : invalid()
      value = 'm.' + device
      if (code) returnCode = 'LS-' + code
    }
    const response = json({ ok: true, returnCode })
    response.cookies.set(cookieName(), value, {
      httpOnly: true,
      secure: origin().startsWith('https:'),
      sameSite: 'strict',
      path: '/',
      maxAge: value ? sessionLife : 0,
    })
    return response
  })
