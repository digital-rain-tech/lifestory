import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const codeLife = 5 * 60
export const sessionLife = 14 * 24 * 60 * 60
const now = () => Math.floor(Date.now() / 1000)

export function origin() {
  const url = new URL(process.env.LIFESTORY_ORIGIN || '')
  if (
    url.origin !== process.env.LIFESTORY_ORIGIN ||
    (url.protocol !== 'https:' &&
      !(
        url.protocol === 'http:' &&
        ['127.0.0.1', 'localhost'].includes(url.hostname)
      ))
  )
    throw new Error('Configure the exact HTTPS origin or a local address')
  return url.origin
}
function sign(data: string) {
  const key = process.env.LIFESTORY_OWNER_KEY
  if (!key || key.length < 40) throw new Error('Set a random 32-byte owner key')
  return createHmac('sha256', key)
    .update([origin(), data].join('|'))
    .digest('base64url')
}
function equal(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
export function accessCode(time = now()) {
  const expires = (time + codeLife).toString(36)
  return expires + '.' + sign('unlock:' + expires).slice(0, 18)
}
export function validCode(code: string, time = now()) {
  if (!/^[0-9a-z]{6,9}\.[a-zA-Z0-9_-]{18}$/.test(code)) return false
  const expires = parseInt(code.split('.')[0], 36)
  return (
    time < expires &&
    expires <= time + codeLife &&
    equal(code, accessCode(expires - codeLife))
  )
}
export function issueSession(time = now()) {
  const payload =
    time + sessionLife + '.' + randomBytes(16).toString('base64url')
  return payload + '.' + sign('session:' + payload)
}
export function validSession(value: string | undefined, time = now()) {
  if (!value || !/^\d{10}\.[\w-]{22}\.[\w-]{43}$/.test(value)) return false
  const [expires, salt, sig] = value.split('.')
  return (
    Number(expires) > time &&
    Number(expires) <= time + sessionLife &&
    equal(sig, sign('session:' + expires + '.' + salt))
  )
}
export const cookieName = () =>
  origin().startsWith('https:') ? '__Host-lifestory' : 'ls_local_owner'

export const memberDevice = (cookie?: string) =>
  cookie && /^m\.[\w-]{43}$/.test(cookie) ? cookie.slice(2) : null
export const memberCode = (code: string) =>
  /^LS-[\w-]{43}$/.test(code) ? code.slice(3) : null

// Demo access never doubles as an owner code or an album membership. Use a
// separate cookie, message domain and lifetime even on a shared family device.
export const demoLife = 7 * 24 * 60 * 60
export const demoCookie = () =>
  origin().startsWith('https:') ? '__Host-lifestory-demo' : 'ls_local_demo'

export function issueDemo(time = now()) {
  const payload = time + demoLife + '.' + randomBytes(16).toString('base64url')
  return payload + '.' + sign('demo-v1:' + payload)
}

export function validDemo(value: string | undefined, time = now()) {
  if (!value || !/^\d{10}\.[\w-]{22}\.[\w-]{43}$/.test(value)) return false
  const [expires, nonce, signature] = value.split('.')
  return (
    Number(expires) > time &&
    Number(expires) <= time + demoLife &&
    equal(signature, sign('demo-v1:' + expires + '.' + nonce))
  )
}

export function demoLimitKey(
  kind: 'ip' | 'email',
  value: string,
  date = new Date(),
) {
  return createHmac(
    'sha256',
    sign('demo-v1:limits:' + date.toISOString().slice(0, 10)),
  )
    .update(kind + '|' + value)
    .digest('hex')
}
