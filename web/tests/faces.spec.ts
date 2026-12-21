import { expect, test, type Page } from '@playwright/test'
import { verifiedBrowser } from './demo-fixture'

const tool = '/preview/faces.html'
const tapFace = (page: Page, id: string) =>
  page.locator('[data-face="' + id + '"]').tap()
const apply = (page: Page) =>
  page.getByRole('button', { name: 'Apply changes' }).tap()
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' }).tap()
const countOf = (page: Page, person: string) =>
  page.locator('#profiles option[value="' + person + '"]:checked')
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
test.beforeEach(async ({ page }) => verifiedBrowser(page))

test('choose only the two wrong faces, inspect a source, preview the impact, undo and reload', async ({
  page,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET' || r.url().includes('/api/')) writes.push(r.url())
  })
  await page.goto(tool)
  await expect(countOf(page, 'mum')).toContainText('6')
  await expect(page.locator('[data-target=mum] img')).toHaveAttribute(
    'src',
    '/ah-ling/shop.webp',
  )
  await tapFace(page, 'shop-0')
  await tapFace(page, 'tape-0')
  await expect(page.locator('#actions')).toContainText('2 selected')
  await page.locator('#actions').getByText('Remove').tap()
  await expect(page.locator('.impact')).toContainText('6 → 4')
  await expect(page.locator('.summary img')).toHaveCount(2)
  await page.locator('.source-photo').first().tap()
  await expect(page.locator('#context img')).toHaveAttribute(
    'src',
    '/ah-ling/shop.webp',
  )
  await page.locator('#close').tap()
  await page.screenshot({ path: info.outputPath('confirm.png') })
  await page.locator('.cancel').tap()
  await expect(countOf(page, 'mum')).toContainText('6')
  await page.locator('#actions').getByText('Remove').tap()
  await page.locator('.match-fields select').first().selectOption('ling')
  await page.locator('.match-fields select').last().selectOption('dad')
  await expect(page.locator('.summary')).toContainText('9 → 10')
  await expect(page.locator('.summary')).toContainText('4 → 5')
  await apply(page)
  await expect(countOf(page, 'mum')).toContainText('4')
  await expect(page.locator('[data-target=mum] img')).toHaveAttribute(
    'src',
    '/ah-ling/tea.webp',
  )
  await page.reload()
  await expect(countOf(page, 'mum')).toContainText('4')
  await undo(page)
  await expect(countOf(page, 'mum')).toContainText('6')
  await expect(page.locator('[data-target=mum] img')).toHaveAttribute(
    'src',
    '/ah-ling/shop.webp',
  )
  expect(errors).toEqual([])
  expect(writes).toEqual([])
})

test('drag and drop requires approval, the overlap distinguishes neither from unsure', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(tool)
  await page.screenshot({
    path: info.outputPath('comparison.png'),
    fullPage: true,
  })
  const tile = page.locator('[data-face=shop-0]')
  await tile.dragTo(page.locator('[data-target=ling]'), { steps: 18 })
  await expect(page.locator('#options')).toBeVisible()
  await expect(page.locator('.summary')).toContainText('6 → 5')
  await expect(countOf(page, 'mum')).toContainText('6')
  await apply(page)
  await expect(countOf(page, 'ling')).toContainText('10')
  await undo(page)
  await tile.dragTo(page.locator('[data-target=hold]'), { steps: 24 })
  await apply(page)
  await expect(page.locator('.joint')).toContainText('Not sure (2)')
  await expect(page.locator('[data-face=shop-0]')).toHaveCount(1)
  await tapFace(page, 'travel-0')
  await page.locator('#actions').getByText('Neither').tap()
  await apply(page)
  await expect(page.locator('.joint')).not.toContainText('(2)')
  await page.locator('[data-mode=grid]').tap()
  await tapFace(page, 'travel-0')
  await expect(page.locator('#actions')).not.toContainText('Neither')
  await page.locator('#actions .primary').tap()
  await page.locator('.match-fields select').selectOption('')
  await expect(
    page.getByRole('button', { name: 'Apply changes' }),
  ).toBeDisabled()
  await page.locator('.match-fields select').selectOption('ling')
  await apply(page)
  await expect(page.locator('[data-face=travel-0]')).toHaveCount(0)
  await page.locator('#reset').tap()
  await expect(countOf(page, 'mum')).toContainText('6')
})

test('portrait selection, manual face placement and bilingual views work on a narrow phone', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 675 })
  await page.goto(tool)
  await expect(page.locator('#modes')).toBeVisible()
  await page.screenshot({ path: info.outputPath('phone.png'), fullPage: true })
  await page.locator('[data-target=mum]').tap()
  await page.getByText('Choose a different portrait').tap()
  await page.locator('.mini-grid button').filter({ hasText: '1963' }).tap()
  await expect(page.locator('[data-target=mum] img')).toHaveAttribute(
    'src',
    '/ah-ling/parents.webp',
  )
  await expect(countOf(page, 'mum')).toContainText('6')
  await page.locator('[data-mode=circle]').tap()
  await page.locator('.tools').getByText('Add a face').tap()
  await page.locator('.library button').first().tap()
  await page.locator('.pick-photo').tap({ position: { x: 120, y: 117 } })
  await expect(page.locator('.candidate')).toContainText('Add Mum here?')
  await page.locator('#options .primary').tap()
  await expect(countOf(page, 'mum')).toContainText('7')
  await undo(page)
  await expect(countOf(page, 'mum')).toContainText('6')
  await page.locator('#language').tap()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant')
  for (const mode of ['compare', 'circle', 'grid']) {
    await page.locator('[data-mode=' + mode + ']').tap()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(320)
  }
  await page.locator('#language').tap()
  await page.locator('#reset').tap()
  await page.reload()
  await expect(page.locator('[data-target=mum] img')).toHaveAttribute(
    'src',
    '/ah-ling/shop.webp',
  )
})
