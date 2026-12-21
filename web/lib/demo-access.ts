import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { demoLimitKey, origin } from './auth'
import { db } from './db'
import { address, deliver, letterHtml, sender, mailReady } from './mail'
import { InputError } from './model'
import { digest } from './storage'

const targets = {
  demo: '/demo',
  tree: '/demo#tree/ling/shop',
  keeper: '/preview/keeper.html',
  faces: '/preview/faces.html',
} as const
const target = z.enum(['demo', 'tree', 'keeper', 'faces'])

export const demoRequest = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('request'),
    email: address,
    website: z.string().max(256).default(''),
    destination: target.default('demo'),
  }),
  z.strictObject({
    action: z.literal('open'),
    token: z.string().regex(/^[\w-]{43}$/),
  }),
  z.strictObject({ action: z.literal('close') }),
])

export function demoLetter(email: string, token: string) {
  // Only the person who explicitly opens the demo submits the token. GET and
  // HEAD never redeem a link, including a mail client's automatic link preview.
  const link = origin() + '/access#open/' + token
  const intro =
    'Here’s your one-time link to the LifeStory demo. Open it within 15 minutes on the device you want to use.'
  const detail =
    'You’ll have seven days of access in that browser. The demo uses a fictional family. This link doesn’t subscribe you to updates or open a private album.'
  const ignore = 'If you didn’t request this link, you can ignore this email.'
  return {
    from: sender(),
    to: [email],
    subject: 'Your LifeStory demo link',
    text: [intro, link, detail, ignore].join('\n\n'),
    html: letterHtml({ intro, link, action: 'Open the demo', detail }),
  }
}

export async function sendDemo(
  email: string,
  ip: string,
  destination: keyof typeof targets,
) {
  if (!mailReady()) throw new InputError('Ask the host for a demo link.', 503)
  const token = randomBytes(32).toString('base64url')
  const hash = digest(token)
  const sql = db()
  const [row] =
    await sql`select lifestory.request_preview(${hash},${demoLimitKey('ip', ip)},${demoLimitKey('email', email)},${destination}) as reserved`
  if (!row.reserved)
    throw new InputError(
      'Please check your inbox for a recent link or try again later.',
      429,
    )
  try {
    await deliver('demo', demoLetter(email, token), hash)
  } catch {
    await sql`select lifestory.consume_preview(${hash})`
    throw new InputError(
      'We couldn’t send the link. Please try again shortly.',
      503,
    )
  }
}

export async function redeemDemo(token: string) {
  const sql = db()
  const [row] =
    await sql`select lifestory.consume_preview(${digest(token)}) as destination`
  const destination = target.safeParse(row.destination)
  if (!destination.success)
    throw new InputError(
      'This link has expired or was already used. Request a new one below.',
      410,
    )
  return targets[destination.data]
}
