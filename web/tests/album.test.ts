import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import sharp from 'sharp'
import {
  accessCode,
  issueSession,
  sessionLife,
  validCode,
  validSession,
} from '../lib/auth'
import { parseAudio } from '../lib/audio'
import { previews } from '../lib/photos'
import { objectKey, signedView } from '../lib/storage'
import { byteRange } from '../lib/download'
import { action } from '../lib/actions'
import { messageFor } from '../lib/waitlist'

process.env.LIFESTORY_OWNER_KEY = randomBytes(32).toString('base64url')
process.env.LIFESTORY_ORIGIN = 'http://127.0.0.1:3191'

test('the signer grants only a short read for one display file', async () => {
  const env = { ...process.env }
  const album = 'e433805e-878e-43b6-b913-ff4a8185a15a'
  const id = 'bc63b012-6d63-42ad-988a-da27e134cd68'
  const secret = randomBytes(32).toString('hex')
  try {
    delete process.env.LIFESTORY_TEST_SOCKET
    delete process.env.LIFESTORY_TEST_MEDIA
    Object.assign(process.env, {
      R2_ACCOUNT_ID: '0'.repeat(32),
      R2_BUCKET: 'synthetic',
      R2_ACCESS_KEY_ID: 'test-key',
      R2_SECRET_ACCESS_KEY: secret,
    })
    for (const variant of ['thumbnail', 'preview', 'voice'] as const) {
      const key = objectKey(album, id, variant)
      const url = new URL((await signedView(key))!)
      assert.equal(
        url.origin,
        'https://' + '0'.repeat(32) + '.r2.cloudflarestorage.com',
      )
      assert.equal(url.pathname, '/synthetic/' + key)
      assert.equal(url.searchParams.get('X-Amz-Expires'), '60')
      assert.equal(url.searchParams.get('X-Amz-SignedHeaders'), 'host')
      assert.match(url.searchParams.get('X-Amz-Signature')!, /^[a-f0-9]{64}$/)
      assert.ok(!url.href.includes(secret))
    }
    await assert.rejects(signedView(objectKey(album, id, 'original')))
    await assert.rejects(signedView(objectKey(album, id, 'voice') + '?other=1'))
    await assert.rejects(signedView('../some-other-album/preview'))
  } finally {
    for (const k of Object.keys(process.env))
      if (!(k in env)) delete process.env[k]
    Object.assign(process.env, env)
  }
})

test('owner codes and cookies are short-lived and origin bound', () => {
  const t = 1797440000
  const code = accessCode(t),
    session = issueSession(t)
  assert.ok(validCode(code, t + 299))
  assert.ok(!validCode(code, t + 300))
  assert.ok(!validCode('wrong', t))
  assert.ok(!validCode(code, t - 1))
  assert.ok(!validSession(code, t))
  assert.ok(validSession(session, t + sessionLife - 1))
  assert.ok(!validSession(session, t + sessionLife))
  assert.ok(!validSession(session + '.', t))
  const origin = process.env.LIFESTORY_ORIGIN
  process.env.LIFESTORY_ORIGIN = 'https://album.example.invalid'
  try {
    assert.ok(!validCode(code, t))
    assert.ok(!validSession(session, t))
  } finally {
    process.env.LIFESTORY_ORIGIN = origin
  }
})
test('secret links are fragments and only a deliberate action confirms', () => {
  const email = messageFor('visitor@example.invalid', 'v-test', 'c-test')
  assert.match(email.text, /signup#confirm\/v-test/)
  assert.match(email.html, /signup#cancel\/c-test/)
  assert.match(email.html, /background:#1553ad/)
  assert.match(email.html, /signup#confirm\/v-test/)
  assert.doesNotMatch(email.html, /\?token|visitor@|api\/album/)
})
test('originals can be rotated safely without leaking EXIF metadata into previews', async () => {
  const original = await sharp({
    create: { width: 640, height: 360, channels: 3, background: '#ae91f5' },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer()
  const view = await previews(original)
  assert.deepEqual([view.width, view.height], [360, 640])
  assert.equal((await sharp(view.preview).metadata()).exif, undefined)
  assert.equal((await sharp(view.thumbnail).metadata()).height, 480)
  await assert.rejects(() => previews(Buffer.from('not a picture')))
  await assert.rejects(() =>
    parseAudio(new File([original], 'voicemail.mp3', { type: 'audio/mpeg' })),
  )
  await assert.rejects(() =>
    parseAudio(new File(['RIFFxxxxWAVE'], 'short.wav')),
  )
})
test('invalid media references and out-of-bounds coordinates are rejected', () => {
  const id = 'cdaa770c-909e-41c3-944a-7f36bdcacfac'
  assert.throws(() => objectKey(id, '../../secret', 'voice'))
  const input = {
    type: 'tag',
    photo: id,
    marker: null,
    name: '',
    point: { x: 0.4, y: 0.6 },
  }
  assert.ok(action.safeParse(input).success)
  assert.ok(!action.safeParse({ ...input, point: { x: 1.01, y: 0.4 } }).success)
})
test('recordings support byte range seeking and reject invalid ranges', () => {
  assert.deepEqual(byteRange('bytes=0-1', 20), { start: 0, end: 1 })
  assert.deepEqual(byteRange('bytes=5-', 20), { start: 5, end: 19 })
  assert.deepEqual(byteRange('bytes=-4', 20), { start: 16, end: 19 })
  assert.deepEqual(byteRange('bytes=11-30', 20), { start: 11, end: 19 })
  for (const r of [
    'bytes=4-3',
    'bytes=20-',
    'bytes=-0',
    'bytes=1-2,4-6',
    'bytes=-',
  ])
    assert.equal(byteRange(r, 20), false)
})
