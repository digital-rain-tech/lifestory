import type { NextRequest } from 'next/server'
import { checkOrigin, handle, json, size } from '@/lib/http'
import { signup, subscription, visitorKey } from '@/lib/waitlist'

export const POST = (req: NextRequest) =>
  handle(async () => {
    checkOrigin(req)
    size(req, 1500)
    const parsed = subscription.safeParse(await req.json())
    if (!parsed.success)
      return json(
        {
          error:
            'Check your email address or open the full link from your email.',
        },
        400,
      )
    const ip =
      (process.env.LIFESTORY_TRUST_PROXY === '1' &&
        req.headers.get('x-real-ip')) ||
      'local'
    await signup(parsed.data, visitorKey(ip))
    return json({ ok: true })
  })
