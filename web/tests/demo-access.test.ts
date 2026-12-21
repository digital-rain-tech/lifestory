import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import {
  demoLimitKey,
  demoCookie,
  demoLife,
  issueDemo,
  validDemo,
  cookieName,
  validSession,
  issueSession,
  memberDevice,
} from '../lib/auth'
import { demoRequest, demoLetter } from '../lib/demo-access'

process.env.LIFESTORY_OWNER_KEY = randomBytes(32).toString('base64url')
process.env.LIFESTORY_ORIGIN = 'https://album.example.invalid'
test('demo expiry and signing are separate from all private album logins', () => {
  const t = 1_800_000_000
  const value = issueDemo(t)
  assert.equal(demoLife, 604800)
  assert.notEqual(demoCookie(), cookieName())
  assert.equal(demoCookie(), '__Host-lifestory-demo')
  assert.equal(validSession(value, t), false)
  assert.equal(memberDevice(value), null)
  assert.equal(validDemo(issueSession(t), t), false)
  assert.equal(validDemo(value, t + demoLife - 1), true)
  assert.equal(validDemo(value, t + demoLife), false)
  assert.equal(validDemo(value, t - 1), false)
  assert.equal(validDemo(value + 'a', t), false)
  process.env.LIFESTORY_ORIGIN = 'https://example.invalid'
  try {
    assert.equal(validDemo(value, t), false)
  } finally {
    process.env.LIFESTORY_ORIGIN = 'https://album.example.invalid'
  }
})

test('demo email, destinations and rotating fingerprints are purpose-specific', () => {
  const email = 'family@example.invalid'
  const token = randomBytes(32).toString('base64url')
  const message = demoLetter(email, token)
  assert.deepEqual(message.to, [email])
  assert.ok(
    message.text.includes('https://album.example.invalid/access#open/' + token),
  )
  assert.match(message.html, /background:#1553ad/)
  assert.ok(
    message.html.includes(
      'href="https://album.example.invalid/access#open/' + token + '"',
    ),
  )
  assert.ok(!message.html.includes('/signup'))
  assert.equal(
    demoRequest.parse({ action: 'request', email: '  FAMILY@example.invalid ' })
      .action,
    'request',
  )
  for (const destination of [
    '/album',
    '//example.invalid',
    '../',
    'constructor',
    'https://example.invalid',
  ]) {
    assert.equal(
      demoRequest.safeParse({ action: 'request', email, destination }).success,
      false,
    )
  }
  const day = new Date('2026-12-01T12:00:00Z')
  const key = demoLimitKey('email', email, day)
  assert.match(key, /^[a-f0-9]{64}$/)
  assert.notEqual(key, demoLimitKey('ip', email, day))
  assert.notEqual(
    key,
    demoLimitKey('email', email, new Date('2026-12-02T12:00:00Z')),
  )
})
