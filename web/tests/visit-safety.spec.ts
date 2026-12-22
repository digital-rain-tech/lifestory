import { test, expect } from '@playwright/test'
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
  recordingNow,
} from './visit-fixture'

test('a second tab cannot interrupt or delete a live visit, and closes with the sign-out', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Needs the simulated microphone.')
  await owner(page)
  const space = await create(page)
  await openRecorder(page, space)
  await seed(page, space, 'owner', await fixture())
  await page.reload()
  await button(page, 'Record a story').click()
  await expect(saved(page)).toContainText('Playable to 0:08')
  // This tab believed no visit was live when it asked which locks are held.
  const other = await page.context().newPage()
  await other.addInitScript(() => {
    navigator.locks.query = async () => ({ held: [], pending: [] })
  })
  await openRecorder(other, space)
  await button(other, 'Delete').click()
  await button(page, 'Continue in a new part').click()
  await expect(recordingNow(page)).toBeVisible()
  await button(other, 'Delete recording').click()
  await expect(other.getByRole('dialog').getByRole('alert')).toContainText(
    'Stop this recording',
  )
  await other.reload()
  await button(other, 'Record a story').click()
  await expect(saved(other)).toContainText('Still recording or saving')
  const now = await page.getByRole('timer').textContent()
  await expect(page.getByRole('timer')).not.toHaveText(now!)
  // Two more parts must still be accepted after the other tab listed them.
  await page.waitForTimeout(4500)
  await button(page, 'Stop recording').click()
  await expect(listen(page)).toHaveCount(2)
  await expect(saved(page)).not.toContainText('couldn’t save')
  await expect(listen(other)).toHaveCount(2)
  // Sign out here. The other tab must not wait for its next check.
  await page.reload()
  await button(page, 'Private album settings').click()
  await button(page, 'Sign out and keep recordings').click()
  await expect(other.getByLabel('Sign-in code')).toBeVisible({ timeout: 4000 })
  await expect(saved(other)).toHaveCount(0)
})

test('skipped time, a short mute and undelivered audio are all reported', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Needs the simulated microphone.')
  await page.addInitScript(() => {
    const w = window as unknown as { drop: boolean; track: MediaStreamTrack }
    const Native = window.MediaRecorder
    window.MediaRecorder = class extends Native {
      constructor(stream: MediaStream, options?: MediaRecorderOptions) {
        super(stream, options)
        w.track = stream.getAudioTracks()[0]
        this.addEventListener(
          'dataavailable',
          (e) => w.drop && e.stopImmediatePropagation(),
        )
      }
    }
  })
  await owner(page)
  const space = await create(page)
  // Remove three seconds from the middle. The end still plays.
  const data = await fixture()
  const input = new Input({
    formats: [WEBM],
    source: new BufferSource(
      Buffer.concat(data.parts.map((p) => Buffer.from(p, 'base64'))),
    ),
  })
  const track = (await input.getPrimaryAudioTrack())!
  const target = new BufferTarget()
  const output = new Output({
    target,
    format: new WebMOutputFormat({ appendOnly: true }),
  })
  const source = new EncodedAudioPacketSource((await track.getCodec())!)
  output.addAudioTrack(source)
  await output.start()
  const decoderConfig = (await track.getDecoderConfig())!
  for await (const p of new EncodedPacketSink(track).packets())
    if (p.timestamp < 3 || p.timestamp >= 6)
      await source.add(p, { decoderConfig })
  await output.finalize()
  await openRecorder(page, space)
  await seed(page, space, 'owner', {
    mime: data.mime,
    parts: [Buffer.from(target.buffer!).toString('base64')],
  })
  await page.reload()
  await button(page, 'Record a story').click()
  await expect(saved(page)).toContainText('About 3 seconds may be missing.')
  await button(page, 'Delete').click()
  await button(page, 'Delete recording').click()
  await expect(saved(page)).toHaveCount(0)

  await button(page, 'Start recording').click()
  await expect(recordingNow(page)).toBeVisible()
  await page.evaluate(async () => {
    const { track } = window as unknown as { track: MediaStreamTrack }
    track.dispatchEvent(new Event('mute'))
    await new Promise((r) => setTimeout(r, 1500))
    track.dispatchEvent(new Event('unmute'))
  })
  await button(page, 'Stop recording').click()
  await expect(saved(page)).toContainText('About 2 seconds may be missing.')
  await button(page, 'Delete').click()
  await button(page, 'Delete recording').click()
  await expect(saved(page)).toHaveCount(0)

  await button(page, 'Start recording').click()
  await expect(recordingNow(page)).toBeVisible()
  await page.evaluate(() => Object.assign(window, { drop: true }))
  await page.waitForTimeout(6000)
  await button(page, 'Stop recording').click()
  await expect(saved(page)).toContainText(/About \d+ seconds may be missing/)
})

test('storage failures are explained and never hide audio already saved', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Needs the simulated microphone.')
  await page.addInitScript(() => {
    const w = window as unknown as { full: string[] }
    w.full = []
    for (const name of ['add', 'put'] as const) {
      const native = IDBObjectStore.prototype[name]
      IDBObjectStore.prototype[name] = function (...args) {
        if (w.full.includes(name))
          throw new DOMException('Full', 'QuotaExceededError')
        return native.apply(this, args)
      }
    }
  })
  const full = (names: string[]) =>
    page.evaluate((full) => Object.assign(window, { full }), names)
  await owner(page)
  const space = await create(page)
  await openRecorder(page, space)
  await full(['add'])
  await button(page, 'Start recording').click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'couldn’t save the recording',
  )
  await expect(button(page, 'Start recording')).toBeVisible()
  await full([])
  await button(page, 'Start recording').click()
  await expect(recordingNow(page)).toBeVisible()
  await full(['add', 'put'])
  await button(page, 'Stop recording').click()
  await expect(saved(page)).toContainText(/Playable to 0:0[1-9]/)
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'couldn’t save more audio',
  )
  await listen(page).click()
  await expect(button(page, 'Use whole recording')).toBeVisible()
})

test('closing during setup turns the microphone off, and the close question takes focus', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Needs the simulated microphone.')
  await page.addInitScript(() => {
    const w = window as unknown as {
      go: () => void
      waiting: boolean
      slow: boolean
      starts: number
      stream: MediaStream
    }
    w.starts = 0
    w.slow = true
    const start = MediaRecorder.prototype.start
    MediaRecorder.prototype.start = function (ms) {
      w.starts++
      start.call(this, ms)
    }
    const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (c) => (w.stream = await get(c))
    const request = navigator.locks.request.bind(navigator.locks) as (
      ...args: unknown[]
    ) => Promise<unknown>
    navigator.locks.request = (async (...args: unknown[]) => {
      if (w.slow && w.stream) {
        w.waiting = true
        await new Promise<void>((resolve) => (w.go = resolve))
      }
      return request(...args)
    }) as typeof navigator.locks.request
  })
  await owner(page)
  const space = await create(page)
  await openRecorder(page, space)
  const dialog = page.getByRole('dialog')
  await button(page, 'Start recording').click()
  await page.waitForFunction(() => 'waiting' in window)
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const state = () =>
    page.evaluate(() => {
      const w = window as unknown as { starts: number; stream: MediaStream }
      return [w.starts, w.stream.getTracks()[0].readyState]
    })
  expect(await state()).toEqual([0, 'ended'])
  await page.evaluate(() => {
    const w = window as unknown as { go: () => void; slow: boolean }
    w.slow = false
    w.go()
  })
  await page.waitForTimeout(1000)
  expect(await state()).toEqual([0, 'ended'])
  expect(await stored(page)).toEqual([0, 0])

  await button(page, 'Record a story').click()
  await button(page, 'Start recording').click()
  await expect(recordingNow(page)).toBeVisible()
  await button(page, 'Stop recording').focus()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Keep recording')).toBeFocused()
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab')
    await expect(button(page, 'Stop recording')).not.toBeFocused()
  }
  await page.keyboard.press('Escape')
  await expect(button(page, 'Keep recording')).toHaveCount(0)
  await expect(button(page, 'Stop recording')).toBeFocused()
})

test('an open tab hides private audio as soon as access ends', async ({
  page,
}) => {
  await owner(page)
  const space = await create(page)
  const keeper = await page.context().browser()!.newContext({ baseURL: origin })
  try {
    const phone = await keeper.newPage()
    const code = await invite(page, space, phone)
    await openRecorder(phone)
    const { access } = await snapshot(phone.request)
    await seed(phone, space, access.member!, await fixture())
    await phone.reload()
    await button(phone, 'Record a story').click()
    await expect(saved(phone)).toContainText('Playable to 0:08')
    // Sign out in another tab while this one cannot reach the server.
    const other = await keeper.newPage()
    await other.goto('/album')
    await button(other, 'Private album settings').click()
    await phone.route('**/api/album*', () => {})
    await button(other, 'Sign out and keep recordings').click()
    await expect(saved(phone)).toHaveCount(0, { timeout: 2000 })
    await phone.unroute('**/api/album*')

    await other.getByLabel('Sign-in code').fill(code)
    await button(other, 'Open album').click()
    await button(other, 'Record a story').click()
    await expect(saved(other)).toHaveCount(1)
    // Deleting and continuing ask too.
    let asked = 0
    await other.route('**/api/album*', (route) => {
      if (!route.request().headers()['x-album-actor'] || asked > 1)
        return route.fallback()
      asked++
      return route.fulfill({ status: 409, json: { error: 'Changed' } })
    })
    await button(other, 'Continue in a new part').click()
    const alert = other.getByRole('dialog').getByRole('alert')
    await expect(alert.filter({ hasText: 'Your access changed' })).toBeVisible()
    await button(other, 'Delete').click()
    await button(other, 'Delete recording').click()
    await expect.poll(() => asked).toBe(2)
    await expect(alert.filter({ hasText: 'Your access changed' })).toHaveCount(
      2,
    )
    expect((await stored(other))[0]).toBe(1)
    await change(page.request, { type: 'revoke', member: access.member }, space)
    // Nothing has told this tab. Opening the recording must ask first.
    await listen(other).click()
    await expect(other.getByLabel('Sign-in code')).toBeVisible({
      timeout: 4000,
    })
    await expect(button(other, 'Use whole recording')).toHaveCount(0)
    expect((await stored(other))[0]).toBe(1)
  } finally {
    await keeper.close()
  }
})

test('a slow check from the last recording leaves the next one alone', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Needs the simulated microphone.')
  await page.addInitScript(() => {
    let calls = 0
    const native = OfflineAudioContext.prototype.decodeAudioData
    OfflineAudioContext.prototype.decodeAudioData = async function (data) {
      if (++calls === 2) await new Promise((r) => setTimeout(r, 3000))
      return native.call(this, data)
    }
  })
  await owner(page)
  const space = await create(page)
  await openRecorder(page, space)
  await button(page, 'Start recording').click()
  // Stop with one part saved, so the last part is the second.
  await expect.poll(async () => (await stored(page))[1]).toBe(1)
  await button(page, 'Stop recording').click()
  await expect(saved(page)).toHaveCount(1)
  await button(page, 'Start recording').click()
  await page.waitForTimeout(4500)
  await expect(button(page, 'Stop recording')).toBeVisible()
  await button(page, 'Stop recording').click()
  await expect(saved(page)).toHaveCount(2)
})

test('deleting covers only what was shown, and a lost last part is reported', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Needs the simulated microphone.')
  await page.addInitScript(() => {
    const w = window as unknown as { drop: boolean }
    const Native = window.MediaRecorder
    window.MediaRecorder = class extends Native {
      constructor(stream: MediaStream, options?: MediaRecorderOptions) {
        super(stream, options)
        this.addEventListener(
          'dataavailable',
          (e) => w.drop && e.stopImmediatePropagation(),
        )
      }
    }
  })
  await owner(page)
  const space = await create(page)
  await openRecorder(page, space)
  await button(page, 'Start recording').click()
  await expect(recordingNow(page)).toBeVisible()
  const other = await page.context().newPage()
  await other.goto('/album?space=' + space)
  await button(other, 'Private album settings').click()
  await button(other, 'Delete').click()
  const before = (await stored(page))[1]
  await expect
    .poll(async () => (await stored(page))[1], { intervals: [50] })
    .toBeGreaterThan(before)
  // The recorder delivers nothing for its last second and a half.
  await page.evaluate(() => Object.assign(window, { drop: true }))
  await page.waitForTimeout(1500)
  await button(page, 'Stop recording').click()
  await expect(saved(page)).toContainText(/About [12] seconds? may be missing/)
  await button(other, 'Delete recording').click()
  await expect(other.getByRole('dialog').getByRole('alert')).toContainText(
    'More was recorded',
  )
  expect((await stored(page))[0]).toBe(1)
  // The warning stays while choosing a part.
  await listen(page).click()
  await expect(button(page, 'Use whole recording')).toBeVisible()
  await expect(
    page.getByText(/^About [12] seconds? may be missing/),
  ).toBeVisible()
})

test('a queued part, a short mute and a failed last write are not mistaken for a clean end', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Needs the simulated microphone.')
  await page.addInitScript(() => {
    const w = window as unknown as {
      hold: boolean
      failures: number
      track: MediaStreamTrack
    }
    w.failures = 0
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, ...key) {
      const done = value?.segments?.some(
        (s: { state: string }) => s.state === 'complete',
      )
      const request = put.call(this, value, ...key)
      // The request succeeds, then the first closing transaction aborts.
      if (done && !w.failures++)
        request.addEventListener('success', () => this.transaction.abort())
      return request
    }
    const Native = window.MediaRecorder
    window.MediaRecorder = class extends Native {
      constructor(stream: MediaStream, options?: MediaRecorderOptions) {
        super(stream, options)
        w.track = stream.getAudioTracks()[0]
        let held: Blob | null = null
        this.addEventListener('dataavailable', (e) => {
          if (!w.hold) return
          e.stopImmediatePropagation()
          if (this.state !== 'inactive') {
            held ??= e.data
            return
          }
          // Deliver the queued part, then an empty final one.
          w.hold = false
          const type = e.data.type
          for (const data of [held ?? new Blob([], { type }), new Blob([])])
            this.dispatchEvent(new BlobEvent('dataavailable', { data }))
        })
      }
    }
  })
  const segment = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const r = indexedDB.open('lifestory-visits', 1)
        r.onsuccess = () => resolve(r.result)
      })
      const r = db.transaction('visits').objectStore('visits').getAll()
      await new Promise((resolve) => (r.onsuccess = resolve))
      db.close()
      return r.result[0].segments[0] as { missingMs: number; state: string }
    })
  await owner(page)
  const space = await create(page)
  await openRecorder(page, space)
  await button(page, 'Start recording').click()
  await expect(recordingNow(page)).toBeVisible()
  // Saved at once, long before the next check fifteen seconds later.
  await page.evaluate(async () => {
    const { track } = window as unknown as { track: MediaStreamTrack }
    track.dispatchEvent(new Event('mute'))
    await new Promise((r) => setTimeout(r, 1200))
    track.dispatchEvent(new Event('unmute'))
  })
  await expect
    .poll(async () => (await segment()).missingMs, { timeout: 3000 })
    .toBeGreaterThan(1000)
  await button(page, 'Stop recording').click()
  await expect(saved(page)).toContainText('About 1 second may be missing')
  expect((await segment()).state).toBe('complete')
  await button(page, 'Delete').click()
  await button(page, 'Delete recording').click()
  await expect(saved(page)).toHaveCount(0)

  await button(page, 'Start recording').click()
  await expect(recordingNow(page)).toBeVisible()
  const before = (await stored(page))[1]
  await expect
    .poll(async () => (await stored(page))[1], { intervals: [50] })
    .toBeGreaterThan(before)
  await page.evaluate(() => Object.assign(window, { hold: true }))
  await page.waitForTimeout(3500) // One queued part, then 1.5 lost seconds.
  await button(page, 'Stop recording').click()
  await expect(saved(page)).toContainText(/About [12] seconds? may be missing/)
})
