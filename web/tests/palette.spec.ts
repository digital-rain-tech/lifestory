import { test, expect, type Locator } from '@playwright/test'
import { verifiedBrowser } from './demo-fixture'
import { button, owner } from './private-fixture'

const blue = 'rgb(21, 83, 173)'
const hover = 'rgb(12, 65, 138)'
const white = 'rgb(255, 255, 255)'

// Check computed styles. More specific rules used to restore the old green
// on hover, even when the resting state looked correct.
async function checkPrimary(action: Locator) {
  const page = action.page()
  await page.mouse.move(1, 1)
  await expect(action).toBeVisible()
  await expect(action).toHaveCSS('background-color', blue)
  await expect(action).toHaveCSS('color', white)
  await action.hover()
  await expect(action).toHaveCSS('background-color', hover)
  await expect(action).toHaveCSS('color', white)
  await page.mouse.down()
  await expect(action).toHaveCSS('background-color', hover)
  await page.mouse.move(1, 1)
  await page.mouse.up()
}

test('the public story, email forms and private entry points use the same blue', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.locator('.brand')).toHaveCSS('color', blue)
  await checkPrimary(
    page.locator('.pitch').getByRole('link', { name: 'Try the demo' }),
  )
  await checkPrimary(button(page, 'Join the waitlist'))
  await page.goto('/preview/blue.html')
  await checkPrimary(page.locator('#play'))
  await page.goto('/access')
  await checkPrimary(button(page, 'Email me a link'))
  await page.getByLabel('Email address').focus()
  await expect(page.getByLabel('Email address')).toHaveCSS(
    'outline-color',
    blue,
  )
  const optIn = page.getByRole('checkbox')
  await optIn.focus()
  await page.keyboard.press('Space')
  await expect(optIn).toBeChecked()
  await expect(optIn).toHaveCSS('outline-color', blue)
  await page.keyboard.press('Space')
  await expect(optIn).not.toBeChecked()
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/demo-access', async (route) => {
    await pending
    await route.fulfill({ json: { ok: true } })
  })
  await page.getByLabel('Email address').fill('colors@example.invalid')
  const send = page.getByRole('button', { name: /Email me a link/ })
  try {
    await send.click()
    await expect(send).toBeDisabled()
    await expect(send).toHaveCSS('background-color', 'rgb(245, 248, 252)')
  } finally {
    release()
  }
  await expect(page.getByText('Check your inbox')).toBeVisible()
  for (const path of ['/join', '/answer', '/signup', '/album']) {
    await page.goto(path)
    await expect(page.locator('.brand')).toHaveCSS('color', blue)
    await expect(page.locator('.brand svg')).toHaveCSS('stroke', blue)
  }
  await checkPrimary(button(page, 'Open album'))
  await owner(page)
  await page.goto('/album')
  await expect(page.locator('.mast nav [aria-current]')).toHaveCSS(
    'color',
    blue,
  )
  await button(page, 'Add photo').click()
  const panel = page.getByRole('dialog')
  await expect(panel.locator('.dialog-body')).toHaveCSS(
    'background-color',
    white,
  )
  await expect(panel.locator('.primary')).toHaveCSS('background-color', blue)
})

test('the bundled album, organizer and face picker agree on actions and selection', async ({
  page,
}) => {
  await verifiedBrowser(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/demo')
  await page.evaluate(() => document.fonts.ready)
  await expect(button(page, 'Play the tour')).toBeInViewport({ ratio: 1 })
  await checkPrimary(button(page, 'Play the tour'))
  await expect(page.locator('.ls-head .brand')).toHaveCSS('color', blue)
  await button(page, 'Explore the tree').click()
  await expect(page.locator('.core .plate')).toHaveCSS('background-color', blue)
  await expect(page.locator('.ls-head [aria-current]')).toHaveCSS('color', blue)
  await page.getByRole('link', { name: 'Record keeper' }).click()
  await checkPrimary(page.locator('#preview'))
  await page.getByRole('link', { name: 'Check faces' }).click()
  await expect(page.locator('#modes [aria-pressed="true"]')).toHaveCSS(
    'color',
    blue,
  )
})
