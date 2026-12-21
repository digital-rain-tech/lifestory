import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { unzipSync, strFromU8 } from 'fflate'
import sharp from 'sharp'
import { accessCode } from '../lib/auth'
import { digest } from '../lib/storage'
import type { Album } from '../lib/model'

const origin = process.env.LIFESTORY_ORIGIN!
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
async function unlock(page: Page) {
  await page.goto('/album')
  await page.getByLabel('Sign-in code').fill(accessCode())
  await button(page, 'Open album').click()
  await expect(button(page, 'Add photo')).toBeVisible()
  const album = await page.request.get('/api/album')
  expect(album.ok()).toBe(true)
  expect((await album.json()).title).toBe('Test album')
}
test('private album, personal memory, reply link, recording and portable download', async ({
  page,
  browser,
  browserName,
  request,
}, info) => {
  test.skip(
    browserName !== 'chromium',
    'The microphone fixture and WebM export check require Chromium.',
  )
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  expect((await request.get('/api/album')).status()).toBe(401)
  expect(
    (
      await request.post('/api/session', {
        headers: { origin },
        data: { code: 'invalid' },
      })
    ).status(),
  ).toBe(401)
  await unlock(page)
  const title = 'Kitchen ' + randomUUID().slice(0, 6)
  const bytes = await sharp({
    create: {
      width: 1000,
      height: 800,
      channels: 3,
      background: '#' + randomUUID().slice(0, 6),
    },
  })
    .jpeg()
    .toBuffer()
  await button(page, 'Add photo').click()
  await page.locator('input[type=file]').setInputFiles({
    name: 'kitchen.jpg',
    mimeType: 'image/jpeg',
    buffer: bytes,
  })
  await page.getByLabel('Photo title').fill(title)
  await page.getByLabel('When', { exact: true }).fill('1978')
  await page.getByLabel('Caption', { exact: true }).fill('Confidential caption')
  await button(page, 'Add to album').click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  const id = await page.evaluate(() => location.hash.split('/')[1])
  expect(id).toMatch(/^[a-f0-9-]{36}$/)
  expect((await request.get('/api/media/preview/' + id)).status()).toBe(401)
  expect((await request.get('/api/export/' + id)).status()).toBe(401)
  expect(
    (
      await page.request.post('/api/album', {
        headers: { origin: 'https://example.invalid' },
        data: {},
      })
    ).status(),
  ).toBe(403)
  const orig = await page.request.get('/api/media/original/' + id)
  expect(orig.headers()['cache-control']).toContain('no-store')
  expect(digest(await orig.body())).toEqual(digest(bytes))
  await button(page, 'Tag someone').click()
  await button(page, 'Choose a face on the photo').click()
  const person = 'Aunt ' + randomUUID().slice(0, 6)
  await page.getByLabel('Name (optional)').fill(person)
  const zoom = page.getByRole('slider', { name: 'Portrait zoom' })
  await zoom.fill('4.8')
  await button(page, 'Save person').click()
  await expect(button(page, 'Edit ' + person)).toBeVisible()
  await expect(
    button(page, 'Edit ' + person).locator('.face-label'),
  ).toHaveText(person)
  await button(page, 'Edit ' + person).click()
  await expect(zoom).toHaveValue('4.8')
  await button(page, 'Close').click()
  await button(page, 'Write a story').click()
  await page
    .getByRole('combobox', { name: 'About', exact: true })
    .selectOption({ label: person })
  await page.getByLabel('Your story').fill('We used to cook every Sunday.')
  await page.getByLabel('Your name').fill('First relative')
  await button(page, 'Save story').click()
  await expect(page.getByText('We used to cook every Sunday.')).toBeVisible()
  await button(page, 'Ask a relative').click()
  await page
    .getByRole('combobox', { name: 'About', exact: true })
    .selectOption({ label: person })
  await page.getByLabel('Your question').fill('Who else was there?')
  await button(page, 'Save question').click()
  await button(page, 'Create private link').click()
  const oldURL = await page.getByLabel('Private link').inputValue()
  await expect(page.getByRole('dialog').getByRole('note')).toContainText(
    'only on this computer',
  )
  const inviteHeaders = (url: string) => ({
    Authorization: 'Bearer ' + url.split('#')[1],
    origin,
  })
  await button(page, 'Turn off link').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(
    (
      await request.get('/api/answer', { headers: inviteHeaders(oldURL) })
    ).status(),
  ).toBe(410)
  await button(page, 'Invite an answer').first().click()
  await button(page, 'Create private link').click()
  const url = await page.getByLabel('Private link').inputValue()
  expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/answer#[\w-]{43}$/)
  await button(page, 'Done').click()
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const link = await guest.request.get(origin + '/api/answer', {
    headers: inviteHeaders(url),
  })
  const view = await link.json()
  expect(Object.keys(view).sort()).toEqual(
    [
      'title',
      'place',
      'taken',
      'prompt',
      'x',
      'y',
      'name',
      'image',
      'album',
      'kind',
      'expires',
    ].sort(),
  )
  expect(view.name).toBe(person)
  expect(view.album).toBe('Test album')
  expect(view.kind).toBe('family')
  const days = (Date.parse(view.expires) - Date.now()) / 86400000
  expect(days).toBeGreaterThan(6.9)
  expect(days).toBeLessThanOrEqual(7)
  expect(
    (
      await guest.request.get(origin + '/api/album', {
        headers: inviteHeaders(url),
      })
    ).status(),
  ).toBe(401)
  await guest.goto(url)
  await expect(
    guest.getByRole('heading', { name: 'Who else was there?' }),
  ).toBeVisible()
  await expect(guest.getByText('Confidential caption')).toHaveCount(0)
  await expect(guest.getByText('A question from Test album')).toBeVisible()
  await expect(guest.getByText(/private family album/)).toBeVisible()
  await expect(
    guest.getByText(
      'This link works once, until ' +
        new Intl.DateTimeFormat('en', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }).format(new Date(view.expires)) +
        '.',
      { exact: false },
    ),
  ).toBeVisible()
  await guest.getByLabel('Your name').fill('Second relative')
  await guest.getByLabel('Your story').fill('The neighbors came over.')
  await guest.screenshot({ path: info.outputPath('guest.png'), fullPage: true })
  await button(guest, 'Send answer').click()
  await expect(guest.getByText('Thank you.')).toBeVisible()
  const replay = await guest.request.post(origin + '/api/answer', {
    headers: inviteHeaders(url),
    multipart: { data: JSON.stringify({ narrator: 'Third', body: 'Replay' }) },
  })
  expect(replay.status()).toBe(410)
  await guest.close()
  await page.reload()
  await expect(page.getByText('The neighbors came over.')).toBeVisible()
  await button(page, 'Record a story').click()
  await page
    .getByRole('combobox', { name: 'About', exact: true })
    .selectOption({ label: person })
  await page.getByLabel('Your name').fill('Mic test')
  await button(page, 'Start recording').click()
  await expect(page.getByRole('timer')).toContainText('0:01')
  await button(page, 'Stop recording').click()
  await expect(page.getByLabel('Play your recording')).toBeVisible()
  await button(page, 'Save story').click()
  await expect(page.getByLabel('Recording by Mic test')).toHaveCount(1)
  const audio = page.getByLabel('Recording by Mic test')
  await audio.evaluate((el: HTMLAudioElement) => el.play())
  await expect
    .poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime))
    .toBeGreaterThan(0)
  const data = await page.request.get('/api/album')
  const album: Album = await data.json()
  expect(JSON.stringify(album)).not.toMatch(/invite_hash|audio_sha256|album_id/)
  const voice = album.stories.find((s) => s.photo_id === id && s.audio_mime)!
  const media = '/api/media/voice/' + voice.id
  expect((await request.get(media)).status()).toBe(401)
  const range = await page.request.get(media, {
    headers: { Range: 'bytes=0-99' },
  })
  expect(range.status()).toBe(206)
  expect((await range.body()).length).toBe(100)
  expect(
    (
      await page.request.get(media, { headers: { Range: 'bytes=40000000-' } })
    ).status(),
  ).toBe(416)
  await page.getByRole('link', { name: 'People', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'People', exact: true }),
  ).toBeVisible()
  await page.getByRole('link', { name: new RegExp(person) }).click()
  await expect(
    page.getByRole('heading', { name: new RegExp(person) }),
  ).toBeVisible()
  await expect(page.getByText('The neighbors came over.')).toBeVisible()
  await expect(page.getByLabel('Recording by Mic test')).toHaveCount(1)
  const zip = await page.request.get('/api/export/' + id)
  expect(zip.status()).toBe(200)
  const archive = unzipSync(await zip.body())
  expect(digest(archive['original.jpg'])).toBe(digest(bytes))
  expect(strFromU8(archive['stories.txt'])).toContain('Second relative')
  expect(strFromU8(archive['metadata.json'])).toContain(person)
  expect(digest(archive['recordings/' + voice.id + '.webm'])).toBe(
    digest(await (await page.request.get(media)).body()),
  )
  await button(page, 'Private album settings').click()
  await button(page, 'Sign out').click()
  await expect(page.getByLabel('Sign-in code')).toBeVisible()
  expect((await page.request.get('/api/album')).status()).toBe(401)
  expect(errors).toEqual([])
})
test('signup is separate, double opt-in, one use and cancellable', async ({
  page,
  request,
}) => {
  const email = randomUUID() + '@example.invalid'
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Your email address' }).fill(email)
  await button(page, 'Join the waitlist').click()
  await expect(page.getByText('Check your inbox')).toBeVisible()
  const letter = JSON.parse(
    await readFile(
      join(
        process.env.LIFESTORY_TEST_MEDIA!,
        'mail-' + digest(email) + '.json',
      ),
      'utf8',
    ),
  )
  const [confirm, cancel] = letter.text
    .split('\n')
    .filter((s: string) => s.includes('/signup#'))
  await page.goto(confirm)
  await button(page, 'Confirm my spot').click()
  await expect(page.getByText('You’re on the list.')).toBeVisible()
  const repeat = await request.post('/api/waitlist', {
    headers: { origin },
    data: { action: 'confirm', token: confirm.split('/').pop() },
  })
  expect(repeat.status()).toBe(410)
  expect((await request.get('/api/album')).status()).toBe(401)
  await page.goto(cancel)
  await button(page, 'Remove my address').click()
  await expect(page.getByText('You’re off the list.')).toBeVisible()
  expect(
    (
      await request.post('/api/waitlist', {
        headers: { origin },
        data: { email: 'wrong' },
      })
    ).status(),
  ).toBe(400)
  expect(
    (
      await request.post('/api/waitlist', {
        headers: { origin: 'https://example.invalid' },
        data: { email },
      })
    ).status(),
  ).toBe(403)
})
