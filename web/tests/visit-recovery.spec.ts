import { test, expect, chromium } from '@playwright/test'
import {
  BufferSource,
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  Input,
  Output,
  WEBM,
  WebMOutputFormat,
} from 'mediabunny'
import { button, origin, owner, change, snapshot } from './private-fixture'
import {
  fixture,
  create,
  invite,
  openRecorder,
  saved,
  listen,
  seed,
  stored,
  tone,
} from './visit-fixture'

test('an interrupted visit opens at its last playable point and shares only a chosen part', async ({
  page,
}) => {
  await owner(page)
  const space = await create(page)
  const data = await fixture()
  // Drop the end of the visit and cut the last stored part inside a packet.
  data.parts = data.parts.slice(0, 11)
  const last = Buffer.from(data.parts[10], 'base64')
  data.parts[10] = last.subarray(0, last.length - 37).toString('base64')
  await openRecorder(page, space)
  await seed(page, space, 'owner', data)
  const writes: number[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST') writes.push(r.postDataBuffer()?.length ?? 0)
  })
  await page.reload()
  await button(page, 'Record a story').click()
  await expect(saved(page)).toContainText(
    'Recording stopped before it was finished. Playable to 0:05.',
  )
  await listen(page).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('End time')).not.toHaveValue('')
  const duration = await page
    .getByLabel('Play private recording')
    .evaluate((a: HTMLAudioElement) => a.duration)
  expect(duration).toBeGreaterThan(5)
  expect(duration).toBeLessThan(5.6)
  await expect(button(page, 'Share with album')).toBeDisabled()
  await dialog.getByLabel('Start time').fill('0:02')
  await dialog.getByLabel('End time').fill('0:04')
  await button(page, 'Preview 0:02').click()
  await expect(page.getByLabel('Play your selection')).toBeVisible()
  expect(writes).toEqual([])
  await dialog.getByLabel('Who is speaking?').fill('Mei')
  await button(page, 'Share with album').click()
  await expect(dialog).toHaveCount(0)
  expect(writes).toHaveLength(1)
  const { stories } = await snapshot(page.request, space)
  expect(stories).toHaveLength(1)
  const wav = await (
    await page.request.get(
      '/api/media/voice/' + stories[0].id + '?space=' + space,
    )
  ).body()
  expect(wav.length).toBe(44 + 2 * 2 * 16000)
  expect([tone(wav, 0.4), tone(wav, 1.4)]).toEqual([2, 3])
  // The visit is still here for another story, until its recorder deletes it.
  await button(page, 'Record a story').click()
  await expect(saved(page)).toHaveCount(1)
  await button(page, 'Delete').click()
  await button(page, 'Delete recording').click()
  await expect(saved(page)).toHaveCount(0)
  expect(await stored(page)).toEqual([0, 0])
  expect((await snapshot(page.request, space)).stories).toHaveLength(1)
})

test('a private visit stays with its recorder across accounts, albums and sign-out', async ({
  page,
}) => {
  await owner(page)
  const space = await create(page)
  const other = await create(page, 'Another family')
  const keeper = await page.context().browser()!.newContext({ baseURL: origin })
  try {
    // One shared phone. First Mei, a contributor, then the owner.
    const phone = await keeper.newPage()
    const code = await invite(page, space, phone)
    await openRecorder(phone)
    const { access } = await snapshot(phone.request)
    await seed(phone, space, access.member!, await fixture())
    await phone.reload()
    await button(phone, 'Record a story').click()
    await expect(saved(phone)).toContainText('Playable to 0:08')
    await phone
      .getByRole('dialog')
      .getByRole('button', { name: 'Close', exact: true })
      .click()
    await button(phone, 'Private album settings').click()
    await expect(saved(phone)).toHaveCount(1)
    await button(phone, 'Sign out and keep recordings').click()
    await expect(phone.getByLabel('Sign-in code')).toBeVisible()
    await owner(phone)
    for (const album of [space, other]) {
      await openRecorder(phone, album)
      await expect(saved(phone)).toHaveCount(0)
      await phone
        .getByRole('dialog')
        .getByRole('button', { name: 'Close', exact: true })
        .click()
      await button(phone, 'Private album settings').click()
      await expect(button(phone, 'Sign out')).toBeVisible()
      await expect(saved(phone)).toHaveCount(0)
    }
    await button(phone, 'Sign out').click()
    await phone.getByLabel('Sign-in code').fill(code)
    await button(phone, 'Open album').click()
    await button(phone, 'Record a story').click()
    await expect(saved(phone)).toHaveCount(1)
    // Revoked access hides the visit. It is not deleted or sent anywhere.
    await change(page.request, { type: 'revoke', member: access.member }, space)
    await phone.reload()
    await expect(phone.getByLabel('Sign-in code')).toBeVisible()
    await expect(saved(phone)).toHaveCount(0)
    expect((await stored(phone))[0]).toBe(1)
    expect((await snapshot(page.request, space)).stories).toEqual([])
  } finally {
    await keeper.close()
  }
})

test('killing the browser loses nothing already confirmed, and recording continues in a new part', async ({
  browserName,
}, info) => {
  test.skip(browserName !== 'chromium', 'Needs the simulated microphone.')
  const launch = async () => {
    const context = await chromium.launchPersistentContext(
      info.outputPath('profile'),
      {
        ...info.project.use.launchOptions,
        baseURL: origin,
        permissions: ['microphone'],
      },
    )
    const page = context.pages()[0] ?? (await context.newPage())
    await owner(page)
    return { context, page }
  }
  let { context, page } = await launch()
  try {
    const space = await create(page)
    await openRecorder(page, space)
    await button(page, 'Start recording').click()
    const status = page.getByText(/^Saved on this device\. Playable to/)
    await expect(status).toBeVisible()
    const seconds = (text: string | null) => {
      const [m, s] = /Playable to (\d+):(\d+)/.exec(text!)!.slice(1).map(Number)
      return 60 * m + s
    }
    const promised = seconds(await status.textContent())
    expect(promised).toBeGreaterThan(0)
    const closed = new Promise((resolve) => context.once('close', resolve))
    const cdp = await context.newCDPSession(page)
    void cdp.send('Browser.crash').catch(() => {})
    await closed
    ;({ context, page } = await launch())
    await openRecorder(page, space)
    await expect(saved(page)).toContainText(
      'before it was finished. Playable to',
    )
    expect(seconds(await saved(page).textContent())).toBeGreaterThanOrEqual(
      promised,
    )
    await button(page, 'Continue in a new part').click()
    await expect(
      page.getByText(/^Saved on this device\. Playable to/),
    ).toBeVisible()
    await button(page, 'Stop recording').click()
    await expect(saved(page)).toHaveCount(1)
    await expect(listen(page)).toHaveCount(2)
    await expect(saved(page)).toContainText('Part 2. Playable to')
    expect((await snapshot(page.request, space)).stories).toEqual([])
  } finally {
    await context.close()
  }
})

test('a full disk or lost microphone keeps the earlier audio, and closing asks first', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Needs the simulated microphone.')
  await page.addInitScript(() => {
    const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (c) => {
      const stream = await get(c)
      Object.assign(window, { testStream: stream })
      return stream
    }
  })
  await owner(page)
  const space = await create(page)
  const dialog = page.getByRole('dialog')
  const recording = page.getByText(/^Saved on this device\. Playable to/)
  await openRecorder(page, space)
  await button(page, 'Start recording').click()
  await expect(recording).toBeVisible()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByText(/^Still recording\./)).toBeVisible()
  await button(page, 'Keep recording').click()
  await expect(button(page, 'Stop recording')).toBeVisible()
  await page.evaluate(() => {
    const stream = (window as unknown as { testStream: MediaStream }).testStream
    const track = stream.getAudioTracks()[0]
    track.stop()
    track.dispatchEvent(new Event('ended'))
  })
  await expect(saved(page)).toContainText(
    'when the microphone was interrupted. Playable to',
  )
  await button(page, 'Delete').click()
  await button(page, 'Delete recording').click()
  await expect(saved(page)).toHaveCount(0)

  await button(page, 'Start recording').click()
  await expect(recording).toBeVisible()
  await page.evaluate(() => {
    IDBObjectStore.prototype.add = () => {
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await expect(saved(page)).toContainText(
    'couldn’t save more audio. Playable to',
  )
  await listen(page).click()
  await expect(button(page, 'Use whole recording')).toBeVisible()
  await button(page, 'Choose another recording').click()
  await expect(saved(page)).toHaveCount(1)

  // Stop and close still keeps what was recorded.
  await page.reload()
  await button(page, 'Record a story').click()
  await button(page, 'Start recording').click()
  await expect(recording).toBeVisible()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await button(page, 'Stop and close').click()
  await expect(dialog).toHaveCount(0)
  await button(page, 'Record a story').click()
  await expect(saved(page)).toHaveCount(2)
  expect((await snapshot(page.request, space)).stories).toEqual([])
})

test('without local storage the short recorder and file choice still work', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Needs the simulated microphone.')
  await page.addInitScript(() =>
    Object.defineProperty(window, 'indexedDB', { value: undefined }),
  )
  await owner(page)
  const space = await create(page)
  await openRecorder(page, space)
  await expect(
    page.getByText(/can’t recover an interrupted recording/),
  ).toBeVisible()
  await expect(button(page, 'Choose a recording')).toBeVisible()
  await button(page, 'Start recording').click()
  await expect(page.getByRole('timer')).toContainText('0:01')
  await button(page, 'Stop recording').click()
  await expect(page.getByLabel('Play your recording')).toBeVisible()
})

// The same tones repeated for an hour in 1,800 parts with no duration or index.
test('an hour-long interrupted visit recovers and yields a late passage', async ({
  page,
}) => {
  const data = await fixture()
  const input = new Input({
    formats: [WEBM],
    source: new BufferSource(
      Buffer.concat(data.parts.map((p) => Buffer.from(p, 'base64'))),
    ),
  })
  const track = (await input.getPrimaryAudioTrack())!
  const packets = []
  for await (const p of new EncodedPacketSink(track).packets())
    if (p.timestamp < 7.9999) packets.push(p)
  const target = new BufferTarget()
  const output = new Output({
    target,
    format: new WebMOutputFormat({ appendOnly: true }),
  })
  const source = new EncodedAudioPacketSource((await track.getCodec())!)
  output.addAudioTrack(source)
  await output.start()
  const config = (await track.getDecoderConfig())!
  for (let loop = 0; loop < 450; loop++)
    for (const p of packets)
      await source.add(p.clone({ timestamp: p.timestamp + 8 * loop }), {
        decoderConfig: config,
      })
  await output.finalize()
  const bytes = Buffer.from(target.buffer!)
  const size = Math.ceil(bytes.length / 1800)
  await owner(page)
  const space = await create(page)
  await openRecorder(page, space)
  await seed(page, space, 'owner', {
    mime: data.mime,
    parts: Array.from({ length: 1800 }, (_, i) =>
      bytes.subarray(i * size, (i + 1) * size).toString('base64'),
    ),
  })
  await page.reload()
  await button(page, 'Record a story').click()
  await expect(saved(page)).toContainText(/Playable to (60:00|59:59)/)
  await listen(page).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/^(60:00|59:59)$/).first()).toBeVisible()
  await expect(button(page, 'Use whole recording')).toHaveCount(0)
  await dialog.getByLabel('Start time').fill('58:26')
  await dialog.getByLabel('End time').fill('58:28')
  await button(page, 'Preview 0:02').click()
  const clip = page.getByLabel('Play your selection')
  await expect(clip).toBeVisible()
  const wav = Buffer.from(
    await clip.evaluate(async (a: HTMLAudioElement) => [
      ...new Uint8Array(await (await fetch(a.src)).arrayBuffer()),
    ]),
  )
  // 58:26 is 438 loops of eight seconds plus two.
  expect([tone(wav, 0.4), tone(wav, 1.4)]).toEqual([2, 3])
})
