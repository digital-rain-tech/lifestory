import type { NextRequest } from 'next/server'
import { checkOrigin, handle, json, size } from '@/lib/http'
import { demoCookie, demoLife, issueDemo, origin } from '@/lib/auth'
import { demoRequest, redeemDemo, sendDemo } from '@/lib/demo-access'

export const POST = (req: NextRequest) =>
  handle(async () => {
    checkOrigin(req)
    size(req, 1500)
    if (!req.headers.get('content-type')?.startsWith('application/json'))
      return json({ error: 'Use the demo request form.' }, 415)
    const data = demoRequest.parse(await req.json())
    if (data.action === 'request') {
      if (!data.website) {
        const ip =
          (process.env.LIFESTORY_TRUST_PROXY === '1' &&
            req.headers.get('x-real-ip')) ||
          'local'
        await sendDemo(data.email, ip, data.destination)
      }
      return json({ ok: true })
    }
    const open = data.action === 'open'
    const path = open ? await redeemDemo(data.token) : '/'
    const response = json({ path })
    response.cookies.set(demoCookie(), open ? issueDemo() : '', {
      httpOnly: true,
      sameSite: 'lax',
      secure: origin().startsWith('https:'),
      path: '/',
      maxAge: open ? demoLife : 0,
    })
    return response
  })
