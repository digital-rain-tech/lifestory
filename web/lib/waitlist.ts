import { createHmac, randomBytes } from 'node:crypto'
import { address, deliver, letterHtml, sender, waitlistEnabled } from './mail'
import { z } from 'zod'
import { db } from './db'
import { origin } from './auth'
import { digest } from './storage'
import { InputError } from './model'

export const subscription = z.union([
  z
    .object({
      email: address,
      website: z.string().max(256).default(''),
    })
    .strict(),
  z
    .object({
      action: z.enum(['confirm', 'cancel']),
      token: z.string().regex(/^[\w-]{43}$/),
    })
    .strict(),
])
export function visitorKey(ip: string) {
  const secret = process.env.LIFESTORY_OWNER_KEY
  if (!secret || secret.length < 40)
    throw new Error('Missing server configuration')
  return createHmac('sha256', secret)
    .update('waitlist|' + new Date().toISOString().slice(0, 10) + '|' + ip)
    .digest('hex')
}
export function messageFor(email: string, verify: string, remove: string) {
  const link = origin() + '/signup#confirm/' + verify
  const cancel = origin() + '/signup#cancel/' + remove
  const intro =
    'You asked to hear when this host can set up an album for you. Confirm your email within 48 hours to join their waitlist.'
  return {
    from: sender(),
    to: [email],
    subject: 'Confirm your spot on the LifeStory waitlist',
    text:
      intro +
      '\n\nConfirm your email\n' +
      link +
      '\n\nIf you didn’t make this request, just ignore this email. To remove your address at any time, use this link.\n' +
      cancel,
    html: letterHtml({
      heading: 'One more step',
      intro,
      link,
      action: 'Confirm my email',
      cancel,
    }),
  }
}
const paused = () =>
  new InputError(
    'Email signup is temporarily unavailable. Please try again shortly.',
    503,
  )
export async function signup(
  data: z.infer<typeof subscription>,
  visitor: string,
) {
  // Let existing subscribers remove their address even if signups have closed.
  if ((!('action' in data) || data.action !== 'cancel') && !waitlistEnabled())
    throw paused()
  const sql = db()
  if ('action' in data) {
    const hash = digest(data.token)
    if (data.action === 'cancel') {
      await sql`select lifestory.cancel_signup(${hash})`
      return
    }
    const [row] = await sql`select lifestory.confirm_signup(${hash}) as ok`
    if (!row.ok)
      throw new InputError(
        'This confirmation was already used or has expired. If you haven’t confirmed, request a new email.',
        410,
      )
    return
  }
  if (data.website) return
  const verify = randomBytes(32).toString('base64url'),
    remove = randomBytes(32).toString('base64url')
  const confirmation = digest(verify)
  const [row] =
    await sql`select lifestory.request_signup(${data.email},${confirmation},${digest(remove)},${visitor}) as reserved`
  if (!row.reserved) return
  try {
    await deliver(
      'signup',
      messageFor(data.email, verify, remove),
      confirmation,
    )
  } catch {
    await sql`select lifestory.failed_signup(${confirmation})`
    throw paused()
  }
}
