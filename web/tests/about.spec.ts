import { test, expect, type Page } from '@playwright/test'
import { button, change, checkSizes, origin, owner } from './private-fixture'
import type { MemberRole } from '../lib/model'

const help = (page: Page) => button(page, 'About LifeStory')
const dialog = (page: Page) =>
  page.getByRole('dialog', { name: 'What is LifeStory?' })
const workplace = async (page: Page) => {
  await owner(page)
  return (
    await change(page.request, {
      type: 'newAlbum',
      kind: 'workplace',
      title: 'Private team reunion',
      dedication: 'A private dedication.',
    })
  ).id!
}
const invite = async (page: Page, space: string, authority: MemberRole) => {
  const { token } = await change(
    page.request,
    { type: 'invite', label: 'Example colleague', authority },
    space,
  )
  return origin + '/join#' + token
}

test('a full invitation survives a refresh and is cleared only after acceptance', async ({
  page,
  browser,
}) => {
  const album = await workplace(page)
  const url = await invite(page, album, 'contributor')
  const member = await browser.newPage({ baseURL: origin })
  try {
    const requests: string[] = []
    member.on('request', (r) => requests.push(r.url()))
    await member.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined })
    })
    await member.goto(url)
    await expect(button(member, 'Accept invitation')).toBeVisible()
    expect(member.url()).toBe(url)
    await member.reload()
    await expect(button(member, 'Accept invitation')).toBeVisible()
    await help(member).click()
    await expect(dialog(member)).toBeVisible()
    await button(member, 'Copy local link').click()
    await expect(member.getByLabel('Public LifeStory link')).toHaveValue(
      process.env.LIFESTORY_ORIGIN + '/about',
    )
    await button(member, 'Close').click()
    expect(member.url()).toBe(url)
    await button(member, 'Accept invitation').click()
    await expect(member.getByLabel('My sign-in code')).toBeVisible()
    await expect(member).toHaveURL(origin + '/join')
    await member.goto(url)
    await expect(member.locator('main').getByRole('alert')).toContainText(
      'already been used',
    )
    expect(requests.some((r) => r.includes(url.split('#')[1]))).toBe(false)
  } finally {
    await member.close()
  }
})

test('incomplete invitations explain what to copy without checking an empty code', async ({
  page,
}) => {
  let checks = 0
  page.on('request', (r) => {
    if (new URL(r.url()).pathname === '/api/session') checks++
  })
  for (const path of ['/join', '/join#short']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Part of this link is missing',
      { timeout: 2800 },
    )
    await expect(page.locator('main')).toContainText('including the #')
    await expect(page.locator('body')).not.toContainText('expired')
    await expect(
      page.getByRole('link', { name: 'Already joined? Sign in' }),
    ).toHaveAttribute('href', '/album')
  }
  expect(checks).toBe(0)
})

test('a public introduction covers both uses and shares no album or sign-in data', async ({
  page,
  browserName,
}, info) => {
  const api: string[] = []
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/')) api.push(r.url())
  })
  await page.goto('/about')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'What is LifeStory?',
    { timeout: 2500 },
  )
  await expect(page.locator('main')).toContainText('private album')
  await expect(page.locator('main')).toContainText('family')
  await expect(page.locator('main')).toContainText('farewell')
  await expect(page.locator('main')).toContainText(
    'with English and Chinese text',
  )
  await expect(page.locator('main')).toContainText(
    '15 illustrated Cantonese voice notes',
  )
  await expect(
    page.locator('header').getByRole('link', { name: 'Try the demo' }),
  ).toHaveAttribute('href', '/demo')
  // The page names the builder and explains how to get a demo link.
  const next = page.locator('main section[aria-label="Try LifeStory"]')
  await expect(next).toContainText('fictional album')
  await expect(next).toContainText('email you a link')
  await expect(
    next.getByRole('link', { name: 'Digital Rain' }),
  ).toHaveAttribute('href', 'https://digitalrain.dev')
  await expect(
    next.getByRole('link', { name: 'Try the demo' }),
  ).toHaveAttribute('href', '/demo')
  await expect(
    next.getByRole('link', { name: 'Join the waitlist' }),
  ).toHaveAttribute('href', '/#waitlist')
  await expect(
    page.locator('header').getByRole('link', { name: 'Sign in' }),
  ).toHaveAttribute('href', '/album')
  const originStory = page
    .locator('details')
    .filter({ hasText: 'What goes in a family story?' })
  await expect(originStory).toBeVisible({ timeout: 2200 })
  await expect(originStory).toHaveJSProperty('open', false)
  const memory = originStory.getByText(/seven minutes fast/)
  await expect(memory).toBeHidden()
  await originStory.locator('summary').click()
  await expect(memory).toBeVisible()
  await expect(originStory).toContainText('record a voice first')
  await expect(originStory.locator('a, .signature')).toHaveCount(0)
  await originStory.locator('summary').click()
  await expect(memory).toBeHidden()
  await expect(page.getByRole('link', { name: /Ah Ling/ })).toHaveAttribute(
    'href',
    '/preview/blue.html',
  )
  await page.getByText('Can I start my own album?', { exact: true }).click()
  await expect(
    page.locator('details').getByRole('link', { name: 'Start your own album' }),
  ).toHaveAttribute('href', '/#join')
  await expect(
    page.locator('details').getByRole('link', { name: 'Try the demo' }),
  ).toHaveAttribute('href', '/demo')
  const copy = page.locator('details').filter({ hasText: 'Can I keep a copy?' })
  await copy.locator('summary').click()
  await expect(copy).toContainText('download the whole album')
  await expect(copy.getByRole('link', { name: 'open format' })).toHaveAttribute(
    'href',
    'https://github.com/digital-rain-tech/lifestory-album',
  )
  if (browserName === 'chromium') {
    await button(page, 'Copy local link').click()
    await expect(page.getByRole('status')).toContainText('Copied')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      process.env.LIFESTORY_ORIGIN + '/about',
    )
  }
  await expect(
    page.getByRole('link', { name: 'Read the privacy notice' }),
  ).toHaveAttribute('href', '/privacy')
  await checkSizes(page, info, 'about-')
  expect(api).toEqual([])
  await page
    .locator('details')
    .getByRole('link', { name: 'Start your own album' })
    .click()
  await expect(page.locator('#waitlist')).toBeInViewport()
})

test('someone signing in with a code can learn what their role can do without leaving the album', async ({
  page,
  browser,
  browserName,
}, info) => {
  const id = await workplace(page)
  const guest = await browser.newPage({
    baseURL: origin,
    viewport: { width: 390, height: 844 },
  })
  try {
    await guest.goto('/album#roles')
    await help(guest).click({ timeout: 2600 })
    await expect(dialog(guest)).toContainText('private album')
    await guest.keyboard.press('Escape')
    await expect(dialog(guest)).toHaveCount(0)
    for (const role of ['contributor', 'viewer', 'organizer'] as const) {
      const url = await invite(page, id, role)
      await guest.goto(url)
      await button(guest, 'Accept invitation').click()
      const code = await guest.getByLabel('My sign-in code').inputValue()
      await guest.context().clearCookies()
      await guest.goto('/album#roles')
      await guest.getByLabel('Sign-in code').fill(code)
      await button(guest, 'Open album').click()
      await expect(guest.getByRole('heading', { level: 1 })).toHaveText(
        'Private team reunion',
      )
      await expect(help(guest)).toBeInViewport()
      if (role === 'contributor')
        await guest.screenshot({ path: info.outputPath('member.jpg') })
      await help(guest).click()
      const panel = dialog(guest)
      await expect(panel).toBeVisible()
      await expect(panel).toContainText(
        role === 'viewer'
          ? 'Play the tour'
          : role === 'organizer'
            ? 'Download album'
            : 'Add a memory',
      )
      await expect(panel).not.toContainText('Private team reunion')
      await expect(panel).not.toContainText('A private dedication.')
      await panel.getByText('Who can see the album?', { exact: true }).click()
      await expect(panel).toContainText('Everyone invited')
      for (const link of await panel.locator('a').all()) {
        await expect(link).toHaveAttribute('target', '_blank')
        await expect(link).toHaveAttribute('rel', /noreferrer/)
        // The public /#join anchor is separate from a private /join# invitation.
        expect([
          '/preview/blue.html',
          'https://github.com/digital-rain-tech/lifestory-album',
          '/album',
          '/demo',
          '/#join',
        ]).toContain(await link.getAttribute('href'))
      }
      if (role === 'contributor') {
        await checkSizes(guest, info, 'help-')
        await panel.evaluate((el) => {
          el.scrollTop = el.scrollHeight
        })
        await expect(button(guest, 'Close')).toBeInViewport({ timeout: 1000 })
        if (browserName === 'chromium') {
          await button(guest, 'Copy local link').click()
          expect(
            await guest.evaluate(() => navigator.clipboard.readText()),
          ).toBe(process.env.LIFESTORY_ORIGIN + '/about')
        }
      }
      await button(guest, 'Close').click()
      await expect(guest).toHaveURL(origin + '/album#roles')
      await expect(guest.getByRole('heading', { level: 1 })).toHaveText(
        'Private team reunion',
      )
      await guest.context().clearCookies()
    }
    await page.goto('/album')
    await page.setViewportSize({ width: 320, height: 700 })
    await expect(button(page, 'Add photo')).toBeVisible()
    await expect(help(page)).toBeInViewport()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320)
    await help(page).click()
    await expect(dialog(page)).toContainText('family album')
  } finally {
    await guest.close()
  }
})
