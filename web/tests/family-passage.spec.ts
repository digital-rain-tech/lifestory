import { test, expect } from '@playwright/test'
import { createHash } from 'node:crypto'
import { open } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'
import {
  button,
  origin,
  owner,
  headers,
  change,
  snapshot,
} from './private-fixture'

const hash = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex')
const rate = 16000
const start = 3173.125
const duration = 180

// Sparse one-hour WAV. Private samples on either side are deliberately loud.
// The intended excerpt starts between whole seconds with no silence as padding.
async function hour(path: string) {
  const length = rate * 3600 * 2
  const header = Buffer.alloc(44)
  header.write('RIFF')
  header.writeUInt32LE(length + 36, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(length, 40)
  const f = await open(path, 'w')
  try {
    await f.truncate(length + 44)
    await f.write(header)
    const marked = Buffer.alloc((duration + 2) * rate * 2)
    for (let i = 0; i < marked.length / 2; i++) {
      const t = i - rate
      marked.writeInt16LE(
        t < 0
          ? 29000
          : t >= rate * duration
            ? -29000
            : t % 40 < 20
              ? 12000
              : -12000,
        i * 2,
      )
    }
    await f.write(marked, 0, marked.length, 44 + (start - 1) * rate * 2)
  } finally {
    await f.close()
  }
}
test('only a previewed three-minute passage from an hour reaches a second listener and the ZIP', async ({
  page,
  browser,
}, info) => {
  const privateName = 'Private-birthday-surprise.wav'
  const source = info.outputPath(privateName)
  await hour(source)
  await owner(page)
  const space = (
    await change(page.request, {
      type: 'newAlbum',
      title: 'A long visit',
      kind: 'family',
      dedication: '',
    })
  ).id!
  const { token } = await change(
    page.request,
    { type: 'invite', authority: 'viewer', label: 'Listener' },
    space,
  )
  const listener = await browser.newPage({ baseURL: origin })
  try {
    expect(
      (
        await listener.request.post('/api/session', {
          headers,
          data: { invite: token },
        })
      ).status(),
    ).toBe(200)
    await page.setViewportSize({ width: 375, height: 760 })
    await page.goto('/album?space=' + space + '#roles')
    const writes: number[] = []
    page.on('request', (req) => {
      if (req.method() === 'POST')
        writes.push(req.postDataBuffer()?.byteLength ?? 0)
    })
    await button(page, 'Record a story').click()
    const dialog = page.getByRole('dialog')
    await dialog.locator('input[type=file]').setInputFiles(source)
    await expect(dialog.getByText('60:00', { exact: true })).toBeVisible()
    await expect(button(page, 'Use whole recording')).toHaveCount(0)
    await expect(button(page, 'Share with album')).toBeDisabled()
    const audio = page.getByLabel('Play private recording')
    await audio.evaluate((a: HTMLAudioElement) => {
      a.currentTime = 3173.125
    })
    await button(page, 'Start here').click()
    const from = dialog.getByLabel('Start time')
    const to = dialog.getByLabel('End time')
    await expect(from).toHaveValue('52:53.125')
    await to.fill('59:59')
    await expect(dialog.getByText(/up to six minutes/)).toBeVisible()
    await expect(button(page, 'Preview clip')).toBeDisabled()
    await to.fill('55:53.125')
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 775 })
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true)
    }
    await button(page, 'Preview 3:00').click()
    await expect(page.getByLabel('Play your selection')).toBeVisible()
    await button(page, 'Change selection').click()
    await expect(button(page, 'Share with album')).toBeDisabled()
    await expect(to).toHaveValue('55:53.125')
    await button(page, 'Preview 3:00').click()
    const clip = page.getByLabel('Play your selection')
    await expect(clip).toBeVisible()
    const digest = await clip.evaluate(async (el: HTMLAudioElement) => {
      await el.play()
      el.pause()
      const bytes = await (await fetch(el.src)).arrayBuffer()
      const d = await crypto.subtle.digest('SHA-256', bytes)
      return Array.from(new Uint8Array(d), (v) =>
        v.toString(16).padStart(2, '0'),
      ).join('')
    })
    expect((await snapshot(listener.request)).stories).toHaveLength(0)
    expect(writes).toEqual([])
    await dialog.getByLabel('Who is speaking?').fill('Wai')
    await dialog.getByLabel('Who is it about?').fill('Mei')
    await button(page, 'Share with album').click()
    await expect(dialog).toHaveCount(0)
    expect(writes).toHaveLength(1)
    expect(writes[0]).toBeLessThan(6_000_000)
    const [story] = (await snapshot(listener.request)).stories
    expect(story.voice?.duration_ms).toBe(duration * 1000)
    const heard = await listener.request.get('/api/media/voice/' + story.id)
    const wav = await heard.body()
    expect(wav.length).toBe(44 + 2 * rate * duration)
    expect(hash(wav)).toBe(digest)
    let mismatches = 0
    for (let i = 0; i < rate * duration; i++) {
      if (wav.readInt16LE(44 + 2 * i) !== (i % 40 < 20 ? 12000 : -12000))
        mismatches++
    }
    expect(mismatches).toBe(0)
    const zip = await page.request.get('/api/album/download?space=' + space)
    expect(zip.status()).toBe(200)
    const files = unzipSync(await zip.body())
    const meta = strFromU8(files['album.json'])
    expect(meta).not.toContain(privateName)
    const stored = JSON.parse(meta).messages[0].recording.file
    expect(hash(files[stored])).toBe(digest)
    expect(Object.keys(files).filter((s) => s.endsWith('.wav'))).toEqual([
      stored,
    ])
  } finally {
    await listener.close()
  }
})

test('changing or abandoning a private recording makes no upload', async ({
  page,
}) => {
  await owner(page)
  await page.goto('/album#roles')
  await button(page, 'Record a story').click()
  const dialog = page.getByRole('dialog')
  await dialog
    .locator('input[type=file]')
    .setInputFiles('public/preview/voice/toronto.mp3')
  await button(page, 'Use whole recording').click()
  await button(page, 'Choose a shorter part').click()
  await expect(button(page, 'Share with album')).toBeDisabled()
  const slider = dialog.getByRole('slider', { name: 'Trim start' })
  await slider.focus()
  await slider.press('ArrowRight')
  await expect(dialog.getByLabel('Start time')).not.toHaveValue('0:00')
  await dialog.getByLabel('Start time').fill('0:01')
  await dialog.getByLabel('End time').fill('0:03')
  await button(page, 'Preview 0:02').click()
  await expect(page.getByLabel('Play your selection')).toBeVisible()
  const boundaries = await page
    .getByLabel('Play your selection')
    .evaluate(async (el: HTMLAudioElement) => {
      const bytes = await (await fetch(el.src)).arrayBuffer()
      const samples = new Int16Array(bytes, 44)
      return [
        samples.length,
        samples.slice(0, 1600).every((s) => s === 0),
        samples.slice(-1600).every((s) => s === 0),
        samples.some((s) => s !== 0),
      ]
    })
  expect(boundaries).toEqual([32000, true, true, true])
  const count = (await snapshot(page.request)).stories.length
  await button(page, 'Choose another recording').click()
  await expect(page.getByLabel('Play your selection')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  expect((await snapshot(page.request)).stories.length).toBe(count)
})
