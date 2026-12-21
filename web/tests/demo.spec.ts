import { test, expect } from '@playwright/test'
import { pages } from '../lib/ah-ling'
import { notes } from '../lib/voice-notes'
import { verifiedBrowser } from './demo-fixture'
test.beforeEach(async ({ page }) => verifiedBrowser(page))

test('a face in California leads to a sister in 1956 and the home movie', async ({
  page,
}) => {
  const errors: string[] = []
  const forbidden: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    // WebKit reports local media blobs as requests. Check their actual origin.
    const url = new URL(r.url())
    if (
      url.pathname.includes('/api/') ||
      url.origin !== process.env.LIFESTORY_ORIGIN
    )
      forbidden.push(r.url())
  })
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  await page.goto('/demo')
  await button('Places').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /California/ })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /The names on the back/ })
    .click()
  await button('Explore Aunt Lai in the tree').click()
  await expect(page.locator('h1')).toContainText('Aunt Lai')
  await page.getByRole('button', { name: /1956, The fourth cup/ }).click()
  await expect(page.getByText('1956 · Age 17')).toBeVisible()
  await button('Explore Mei in the tree').click()
  await button('Who was there?').click()
  await page.getByRole('combobox').selectOption('lai')
  await expect(page.getByRole('dialog').locator('.ls-list button')).toHaveCount(
    2,
  )
  await page.keyboard.press('Escape')
  await button('Find someone').click()
  await page.getByLabel('Search family').fill('爸爸')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Mr Lau/ })
    .click()
  await page
    .getByRole('button', { name: /December 1984, Every Sunday/ })
    .click()
  await button('Watch film').click()
  await expect(page.locator('video')).toHaveJSProperty('muted', true)
  await page.waitForFunction(
    () => document.querySelector('video')!.readyState >= 2,
  )
  await page.keyboard.press('Escape')
  await button('Dad’s cassette').click()
  await expect(page.getByRole('dialog')).toContainText('Morning, Ah Ling.')
  await page.keyboard.press('Escape')
  await button('Find someone').click()
  await page.getByLabel('Search family').fill('玉姨')
  await page.getByRole('button', { name: /Ah Yu/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ah Yu')
  await expect(button('Find a relative')).toBeVisible()
  await page.goBack()
  await expect(page.locator('h1')).toContainText('Mr Lau')
  expect(errors).toEqual([])
  expect(forbidden).toEqual([])
})

test('Cantonese tour resumes exactly, changes photos automatically and reaches the waitlist', async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  await page.goto('/demo')
  await button('Play the tour').click()
  const track = page.locator('audio[hidden]')
  await expect(button('Pause tour')).toBeVisible()
  await page.waitForFunction(
    () => document.querySelector('audio')!.currentTime > 0.35,
  )
  await button('Pause tour').click()
  const at = await track.evaluate((el) => (el as HTMLAudioElement).currentTime)
  await button('Explore Ah Ching in the tree').click()
  await page.getByRole('button', { name: /Resume tour · 1 of 15/ }).click()
  await expect(button('Pause tour')).toBeVisible()
  expect(
    await track.evaluate((el) => (el as HTMLAudioElement).currentTime),
  ).toBeGreaterThanOrEqual(at)
  await button('Mute tour').click()
  await expect(track).toHaveJSProperty('muted', true)
  await button('Unmute tour').click()
  for (const step of pages) {
    await track.evaluate((el, t) => {
      ;(el as HTMLAudioElement).currentTime = t
    }, notes[step.id].at + 1)
    await expect(page.locator('h1')).toHaveText(step.title)
  }
  await track.evaluate((el) => {
    const a = el as HTMLAudioElement
    a.currentTime = a.duration - 0.3
  })
  await expect(page.getByRole('dialog')).toContainText(
    'Whose voice would you keep?',
  )
  await expect(page.getByRole('dialog')).toContainText(
    'Want to make your own album?',
    { timeout: 2400 },
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: test.info().outputPath('demo-end.jpg') })
  await page
    .getByRole('dialog')
    .getByRole('link', { name: 'Start your own album' })
    .click()
  await expect(page.getByLabel('Your email address')).toBeVisible()
})

test('portraits, labels and story controls fit every layout', async ({
  page,
}, info) => {
  await page.goto('/demo')
  for (const [width, height] of [
    [320, 670],
    [390, 844],
    [768, 1024],
    [930, 700],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await page.getByRole('button', { name: 'The story', exact: true }).click()
    await page.getByRole('button', { name: 'Explore the tree' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Ah Ling',
    )
    // The first frame should already use the measured layout. Waiting for
    // animations here would miss labels that are covered on initial display.
    const covered = await page.locator('.wheel').evaluate((wheel) => {
      const faces = [...wheel.querySelectorAll('.tree-node')]
      return faces
        .filter((face) => {
          const label = face.querySelector('.plate')!.getBoundingClientRect()
          return faces.some((other) => {
            if (face === other) return false
            const box = other
              .querySelector('.portrait')!
              .getBoundingClientRect()
            const x = box.left + box.width / 2
            const y = box.top + box.height / 2
            const dx = Math.max(0, label.left - x, x - label.right)
            const dy = Math.max(0, label.top - y, y - label.bottom)
            return Math.hypot(dx, dy) < box.width / 2
          })
        })
        .map((face) => face.getAttribute('aria-label'))
    })
    expect(covered).toEqual([])
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map((i) => i.decode()))
    })
    await page.screenshot({
      path: info.outputPath('family-' + width + '.png'),
      fullPage: true,
    })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
    const missed = await page.locator('.tree-node').evaluateAll((nodes) =>
      nodes
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return r.width < 40 || r.left < 0 || r.right > innerWidth
        })
        .map((n) => n.textContent),
    )
    expect(missed).toEqual([])
  }
})
