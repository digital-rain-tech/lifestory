import { test, expect } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import { unzipSync } from 'fflate'
import sharp from 'sharp'
import { accessCode } from '../lib/auth'
import { digest } from '../lib/storage'
import type { Album } from '../lib/model'

// Three minutes of silence, 16 kHz mono PCM. Both files in this test exceed
// the default Vercel 4.5 MB request limit.
function silentRecording() {
  const length = 180 * 16000 * 2
  const wav = Buffer.alloc(44 + length)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + length, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(16000, 24)
  wav.writeUInt32LE(32000, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(length, 40)
  return wav
}

test('large scan and guest audio survive export, retry and simultaneous replies', async ({
  page,
  request,
}) => {
  const origin = process.env.LIFESTORY_ORIGIN!
  const owner = page.request
  const login = await owner.post('/api/session', {
    headers: { origin },
    data: { code: accessCode() },
  })
  expect(login.ok()).toBe(true)
  const before: Album = await (await owner.get('/api/album')).json()
  expect(before.title).toBe('Test album')
  const raw = { width: 1500, height: 1200, channels: 3 as const }
  const scan = await sharp(randomBytes(raw.width * raw.height * 3), { raw })
    .png()
    .toBuffer()
  expect(scan.length).toBeGreaterThan(5_000_000)
  const save = async (
    data: object,
    file?: { name: string; mimeType: string; buffer: Buffer },
  ) => {
    const result = await owner.post('/api/album', {
      headers: { origin },
      multipart: { data: JSON.stringify(data), ...(file ? { file } : {}) },
    })
    expect(result.status()).toBe(201)
    return result.json()
  }
  const fields = {
    type: 'add',
    details: {
      title: 'Scan',
      taken: '1980',
      place: 'Home',
      caption: 'Owner only',
    },
  }
  const png = { name: 'large.png', mimeType: 'image/png', buffer: scan }
  const added = await save(fields, png)
  const duplicate = await save(fields, png)
  expect(duplicate.duplicate).toBe(true)
  expect(duplicate.id).toBe(added.id)
  const q = await save({
    type: 'ask',
    photo: added.id,
    marker: null,
    prompt: 'What did you hear?',
  })
  const invite = await save({ type: 'link', question: q.id, share: true })
  const audio = silentRecording()
  const reply = () =>
    request.post('/api/answer', {
      headers: { origin, authorization: 'Bearer ' + invite.token },
      multipart: {
        data: JSON.stringify({ narrator: 'Relative', body: 'My answer' }),
        file: { name: 'voice.wav', mimeType: 'audio/wav', buffer: audio },
      },
    })
  const replies = await Promise.all([reply(), reply()])
  expect(replies.map((r) => r.status()).sort()).toEqual([201, 410])
  const after: Album = await (await owner.get('/api/album')).json()
  const stories = after.stories.filter((s) => s.question_id === q.id)
  expect(stories).toHaveLength(1)
  expect(after.photos).toHaveLength(before.photos.length + 1)
  const voice = '/api/media/voice/' + stories[0].id
  const partial = await owner.get(voice, {
    headers: { Range: 'bytes=1048576-1048831' },
  })
  expect(partial.status()).toBe(206)
  expect(partial.headers()['content-range']).toBe(
    'bytes 1048576-1048831/' + audio.length,
  )
  expect((await partial.body()).length).toBe(256)
  expect((await request.get(voice)).status()).toBe(401)
  const zip = await owner.get('/api/export/' + added.id)
  const files = unzipSync(await zip.body())
  expect(digest(files['original.png'])).toBe(digest(scan))
  expect(digest(files['recordings/' + stories[0].id + '.wav'])).toBe(
    digest(audio),
  )
})
