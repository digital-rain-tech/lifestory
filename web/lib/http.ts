import { NextRequest, NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { origin } from './auth'
import { InputError } from './model'

export const privacy = {
  'Cache-Control': 'private, no-store, max-age=0',
  Vary: 'Cookie, Authorization',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
}
export function json<T>(data: T, status = 200) {
  return NextResponse.json(data, { status, headers: privacy })
}

export function checkOrigin(req: NextRequest) {
  const expected = new URL(origin())
  if (
    req.headers.get('host') !== expected.host ||
    (req.method !== 'GET' && req.headers.get('origin') !== expected.origin)
  )
    throw new InputError('Please open the album at its usual address.', 403)
}
export function size(req: Request, max: number) {
  const length = req.headers.get('content-length')
  if (!length || !/^\d+$/.test(length))
    throw new InputError('File size required.', 411)
  if (Number(length) > max) throw new InputError('That file is too large.', 413)
}
export async function readForm(req: Request, limit: number) {
  size(req, limit + 128 * 1024)
  if (!req.headers.get('content-type')?.startsWith('multipart/form-data;'))
    throw new InputError('Use a form to send this.')
  const form = await req.formData()
  const fields = form.get('data')
  const file = form.get('file')
  if (
    typeof fields !== 'string' ||
    fields.length > 80000 ||
    (file !== null && !(file instanceof File))
  )
    throw new InputError('Check your form and try again.')
  return { data: JSON.parse(fields) as unknown, file }
}
export async function handle(fn: () => Promise<Response>) {
  try {
    return await fn()
  } catch (error) {
    if (error instanceof InputError)
      return json({ error: error.message }, error.status)
    if (error instanceof ZodError || error instanceof SyntaxError)
      return json({ error: 'Check the fields and try again.' }, 400)
    const code = (error as { code?: string })?.code
    if (code === '42501')
      return json({ error: 'You don’t have access to do that.' }, 403)
    if (code === '23514')
      return json({ error: 'Check the details for this memory.' }, 400)
    if (code === '23505')
      return json({ error: 'This person is already named in the photo.' }, 409)
    if (code === '23503')
      return json(
        {
          error:
            'That person or photo is linked to a story or question. Refresh the album before trying again.',
        },
        409,
      )
    // Database errors can include personal details. Never send or log the raw error.
    console.error(
      'LifeStory request failed',
      typeof code === 'string' && /^[A-Z0-9_]{1,24}$/.test(code)
        ? code
        : 'server',
    )
    return json(
      { error: 'The album is unavailable right now. Please try again.' },
      503,
    )
  }
}
