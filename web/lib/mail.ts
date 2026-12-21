import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { origin } from './auth'
import { digest } from './storage'

export const address = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((s) => s.toLowerCase())

export function mailReady() {
  if (process.env.LIFESTORY_TEST_SOCKET)
    return Boolean(
      process.env.LIFESTORY_TEST_MEDIA &&
      !process.env.VERCEL &&
      origin().startsWith('http://127.0.0.1:'),
    )
  return Boolean(
    process.env.RESEND_API_KEY &&
    address.safeParse(process.env.LIFESTORY_MAIL_FROM).success &&
    origin().startsWith('https://'),
  )
}
// Demo invitations and the host's subscription list are independent.
export function waitlistEnabled() {
  return process.env.LIFESTORY_WAITLIST === '1' && mailReady()
}
export function sender() {
  return (
    'LifeStory <' +
    address
      .catch('hello@example.invalid')
      .parse(process.env.LIFESTORY_MAIL_FROM) +
    '>'
  )
}

type Letter = {
  from: string
  to: string[]
  subject: string
  text: string
  html: string
}

// Email clients need inline styles. Both messages use the site palette and
// only contain our own copy and server-generated links.
export function letterHtml({
  heading,
  intro,
  link,
  action,
  detail,
  cancel,
}: {
  heading?: string
  intro: string
  link: string
  action: string
  detail?: string
  cancel?: string
}) {
  return `<div style="max-width:480px;margin:30px auto;padding:20px;background:#ffffff;color:#182237;font:17px/1.55 Arial,sans-serif">
    <strong style="font-size:25px;letter-spacing:-1px;color:#1553ad">LifeStory</strong>
    ${heading ? `<h1 style="font-size:28px;line-height:1.2">${heading}</h1>` : ''}
    <p>${intro}</p>
    <p><a style="display:inline-block;background:#1553ad;color:#ffffff;padding:12px 18px;font-weight:600;text-decoration:none;border-radius:7px" href="${link}">${action}</a></p>
    ${detail ? `<p>${detail}</p>` : ''}
    <p style="font-size:15px;color:#485974">If you didn’t request this link, you can ignore this email.${cancel ? ` You can also <a style="color:#1553ad" href="${cancel}">remove your address</a> at any time.` : ''}</p>
  </div>`
}

export async function deliver(
  purpose: 'signup' | 'demo',
  letter: Letter,
  tokenHash: string,
) {
  const [email] = letter.to
  const key = process.env.RESEND_API_KEY
  const folder = process.env.LIFESTORY_TEST_MEDIA
  if (
    folder &&
    process.env.LIFESTORY_TEST_SOCKET &&
    !process.env.VERCEL &&
    origin().startsWith('http://127.0.0.1:')
  ) {
    // Only synthetic .invalid addresses can reach the isolated local mailbox.
    if (!email.endsWith('@example.invalid'))
      throw new Error('Email unavailable')
    await writeFile(
      join(
        folder,
        (purpose === 'signup' ? 'mail-' : 'demo-') + digest(email) + '.json',
      ),
      JSON.stringify(letter),
      { mode: 0o600 },
    )
    return
  }
  if (!key || !mailReady() || process.env.LIFESTORY_TEST_SOCKET)
    throw new Error('Email unavailable')
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    headers: {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      'Idempotency-Key': purpose + '-' + tokenHash,
    },
    body: JSON.stringify(letter),
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) throw new Error('Email unavailable')
}
