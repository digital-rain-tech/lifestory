import { expect, test } from '@playwright/test'

import { verifiedBrowser } from './demo-fixture'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

test('a relative can hear one person’s stories without any editor or private API', async ({
  page,
}) => {
  const unexpected: string[] = []
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (path.startsWith('/api/') || path.endsWith('keeper.js'))
      unexpected.push(path)
  })
  await page.goto('/preview/blue.html')
  await expect(page.locator('#keeper')).toHaveCount(0)
  await expect(
    page.getByText(/fictional family · illustrations and synthetic voices/),
  ).toBeInViewport()
  await expect(page.locator('#count')).toHaveText('7 of 15')
  await page.locator('#people').getByRole('button', { name: /Dad/ }).tap()
  await expect(page.locator('#count')).toHaveText('1 of 5')
  await expect(page.locator('#where')).toContainText('1963')
  await page.locator('#play').tap()
  const player = page.locator('article audio')
  await expect
    .poll(() => player.evaluate((el: HTMLAudioElement) => el.currentTime))
    .toBeGreaterThan(0)
  await page.locator('#lang').tap()
  await expect(page.getByText(/虛構家庭/)).toBeVisible()
  await expect(page.locator('#play-label')).toHaveText('暫停')
  await player.evaluate((el: HTMLAudioElement) => {
    el.currentTime = el.duration - 0.12
  })
  await expect(page.locator('#count')).toHaveText('2 / 5')
  await expect(page.locator('#play-label')).toHaveText('暫停')
  await page.locator('#picture').tap()
  await expect(page.locator('#play-label')).toHaveText('播放')
  await page.locator('#all').tap()
  await expect(page.locator('#count')).toHaveText('5 / 15')
  expect(unexpected).toEqual([])
})

test('the public story offers signup only when the last recording ends', async ({
  page,
}) => {
  await page.goto('/preview/blue.html?memory=window')
  await expect(page.locator('#count')).toHaveText('15 of 15')
  const signup = page.locator('.tour-signup')
  await expect(signup).toBeHidden()
  await page.locator('#play').tap()
  const player = page.locator('article audio')
  await expect
    .poll(() => player.evaluate((el: HTMLAudioElement) => el.currentTime))
    .toBeGreaterThan(0)
  await expect(signup).toBeHidden()
  await player.evaluate((el: HTMLAudioElement) => {
    el.currentTime = el.duration - 0.25
  })
  await expect(signup).toBeVisible({ timeout: 3000 })
  await expect(signup).toContainText('Want to make your own album?')
  await expect(
    signup.getByRole('link', { name: 'Start your own album' }),
  ).toHaveAttribute('href', '/#join')
  await page.screenshot({
    path: test.info().outputPath('public-end.jpg'),
    fullPage: true,
  })
  await page.locator('#lang').tap()
  await expect(signup).toContainText('想整本自己嘅相簿？')
  await expect(signup.getByRole('link')).toHaveText('建立自己的相簿')
  await page.locator('#play').tap()
  await expect(signup).toBeHidden()
})

test('a record keeper can try changing dates and tags in the demo without saving them', async ({
  page,
}) => {
  await verifiedBrowser(page)
  const writes: string[] = []
  page.on('request', (req) => {
    if (req.method() !== 'GET' || req.url().includes('/api/'))
      writes.push(req.url())
  })
  await page.goto('/preview/blue.html?organize=1')
  await expect(page.locator('#year')).toHaveValue('1984')
  await expect(page.locator('#added')).toHaveValue('2025')
  await page.locator('#find').fill('Dad')
  await expect(page.locator('#shelf button')).toHaveCount(5)
  await page.locator('#sort').selectOption('copyYear')
  await expect(page.locator('#shelf [aria-current=true]')).toContainText('2025')
  await page.locator('#year').fill('1982')
  await page.locator('#headline').fill('In the shop')
  await page.locator('#add').selectOption('wai')
  await page.locator('#preview').tap()
  await expect(page.locator('#where')).toContainText('1982')
  await expect(page.locator('#memory')).toHaveText('In the shop')
  await expect(page.locator('#people')).toContainText('Wai')
  await expect(page.locator('#people')).toContainText('Age 16')
  await page.locator('#return').tap()
  await page.reload()
  await expect(page.locator('#year')).toHaveValue('1984')
  await expect(page.locator('#tags')).not.toContainText('Wai')
  expect(writes).toEqual([])
})

test('the style switcher leaves a playing recording and the selected language alone', async ({
  page,
}) => {
  await page.goto('/preview/family.html?compare=denim')
  await page.locator('#listen').tap()
  await page.locator('#language').tap()
  for (const variant of ['cherry', 'mint', 'original', 'denim']) {
    const choice = page.locator('.compare [value="' + variant + '"]')
    await choice.tap()
    await expect(choice).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#title')).toHaveText('我同阿爸喺錶舖')
    await expect(page.locator('#action')).toHaveText('暫停')
  }
})

test('the print opens with both dates and no checklist, and corrections survive reopening the sources', async ({
  page,
}) => {
  await verifiedBrowser(page)
  await page.goto('/preview/keeper.html')
  await expect(page.locator('#year')).toHaveValue('1984')
  await expect(page.locator('#added')).toHaveValue('2025')
  await expect(page.locator('#tags')).not.toContainText('Yan')
  await expect(page.locator('#proposals')).toBeHidden()
  await page.locator('#year').fill('1983')
  await page.locator('#suggestions summary').tap()
  await expect(page.locator('#proposals')).toContainText(
    'Back of the print · 1984',
  )
  await expect(page.locator('#proposals')).toContainText('Copy record · 2025')
  await expect(page.locator('#proposals button')).toHaveCount(0)
  await expect(page.locator('#headline')).toHaveValue('Dad and me at his shop')
  await page.locator('.recording summary').tap()
  await page.getByRole('button', { name: 'Use Seven minutes fast' }).tap()
  await expect(page.locator('#headline')).toHaveValue('Seven minutes fast')
  await page.locator('#preview').tap()
  await expect(page.locator('#memory')).toHaveText('Seven minutes fast')
  await expect(page.locator('#where')).toContainText('1983')
  await page.locator('#return').tap()
  await page.locator('#suggestions summary').tap()
  await expect(page.locator('#year')).toHaveValue('1983')
  await page.locator('#reset').tap()
  await expect(page.locator('#headline')).toHaveValue('Dad and me at his shop')
  await expect(page.locator('#year')).toHaveValue('1984')
  await expect(page.locator('#added')).toHaveValue('2025')
})
