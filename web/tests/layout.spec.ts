import { test, expect } from '@playwright/test'
import { accessCode } from '../lib/auth'
test('owner gate and responsive photo layout', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1440, height: 915 })
  await page.goto('/album')
  await expect(page.getByLabel('Sign-in code')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: info.outputPath('locked.png') })
  await page.getByLabel('Sign-in code').fill(accessCode())
  await page.getByRole('button', { name: 'Open album' }).click()
  await expect(page.getByRole('button', { name: 'Add photo' })).toBeVisible()
  const album = await (await page.request.get('/api/album')).json()
  const demo = album.photos.find(
    (photo: { title: string }) => photo.title === 'Dinner at home',
  )
  if (demo) {
    await page.goto('/album#photo/' + demo.id)
    await expect(
      page.getByRole('heading', { name: 'Dinner at home', exact: true }),
    ).toBeVisible()
  }
  await expect(
    page.getByRole('button', { name: 'Record a story' }),
  ).toBeVisible()
  await expect(page.locator('.photo-surface img')).toBeVisible()
  for (const [width, height] of [
    [1440, 915],
    [1280, 720],
    [1024, 768],
    [820, 1024],
    [390, 844],
    [320, 695],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map((i) => i.decode()))
    })
    await page.screenshot({
      path: info.outputPath('photo-' + width + '.png'),
      fullPage: true,
    })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }
  expect(errors).toEqual([])
})
