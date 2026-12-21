import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { digest } from '../lib/storage'
import { demoCookie } from '../lib/auth'

const origin = process.env.LIFESTORY_ORIGIN!
const endpoint = '/api/demo-access'
const letter = async (email: string, purpose = 'demo') =>
  JSON.parse(
    await readFile(
      join(
        process.env.LIFESTORY_TEST_MEDIA!,
        purpose + '-' + digest(email) + '.json',
      ),
      'utf8',
    ),
  )
const emailAddress = () => randomUUID() + '@example.invalid'

test('public links stay on the story and signed-out browsers get no editor markup or assets', async ({
  page,
  request,
}) => {
  for (const path of [
    '/',
    '/about',
    '/preview/blue.html',
    '/preview/family.html',
    '/preview/photo.html',
    '/preview.html',
    '/access',
  ]) {
    const response = await request.get(path)
    expect(response.status(), path).toBe(200)
    expect(await response.text(), path).not.toMatch(
      /family tree|record keeper|Check faces|face-review|keeper\.js|id="organizer"|家譜/i,
    )
  }
  for (const path of [
    '/demo',
    '/preview/keeper.html',
    '/preview/faces.html',
    '/preview/blue.html?organize=1',
  ]) {
    const response = await request.get(path)
    expect(new URL(response.url()).pathname).toBe('/access')
    expect(await response.text()).not.toContain('Family tree')
  }
  for (const file of [
    'faces.js',
    'face-review.js',
    'faces.css',
    'keeper.js',
    'metadata.js',
    'keeper.css',
    'navigation.js',
    'navigation.css',
  ]) {
    const response = await request.get('/preview/' + file)
    expect(response.status(), file).toBe(401)
    expect(response.headers()['cache-control']).toContain('no-store')
    expect((await response.body()).length).toBe(0)
  }
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      value: async () => {
        document.body.dataset.nativeShare = 'unexpected'
      },
    })
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (url: string) => {
          document.body.dataset.shared = url
        },
      },
    })
  })
  await page.goto('/?private=ignored#irrelevant')
  await page.getByRole('button', { name: 'Copy local link' }).click()
  await expect(page.locator('.family-invitation')).toContainText(
    'only on this computer',
  )
  await expect(page.locator('body')).not.toHaveAttribute(
    'data-native-share',
    'unexpected',
  )
  await expect(page.locator('body')).toHaveAttribute(
    'data-shared',
    process.env.LIFESTORY_ORIGIN + '/#film',
  )
  await page.goto('/preview/blue.html?memory=parents&lang=zh#irrelevant')
  await expect(page.locator('#where')).toContainText('1963')
  await page.locator('#share').click()
  await expect(page.locator('#local-only')).toContainText('這部電腦')
  await expect(page.locator('body')).not.toHaveAttribute(
    'data-native-share',
    'unexpected',
  )
  await expect(page.locator('body')).toHaveAttribute(
    'data-shared',
    process.env.LIFESTORY_ORIGIN + '/preview/blue.html?memory=parents&lang=zh',
  )
  await page.locator('#forward').click()
  await page.locator('#share').click()
  await expect(page.locator('body')).toHaveAttribute(
    'data-shared',
    process.env.LIFESTORY_ORIGIN + '/preview/blue.html?memory=roof&lang=zh',
  )
})

test('one explicit mail click opens the requested tool only in that browser for seven days', async ({
  page,
  request,
  browser,
}) => {
  const email = emailAddress()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/preview/faces.html')
  await expect(
    page.getByRole('heading', { name: 'Try the full demo' }),
  ).toBeVisible()
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await page.getByLabel('Email address').fill(email)
  await page.getByRole('button', { name: 'Email me a link' }).click()
  await expect(page.getByText('Check your inbox')).toBeVisible()
  const mail = await letter(email)
  await expect(letter(email, 'mail')).rejects.toMatchObject({ code: 'ENOENT' })
  const link: string = mail.text
    .split('\n')
    .find((line: string) => line.includes('/access#open/'))
  expect(link.startsWith(origin + '/access#open/')).toBe(true)
  await request.get(link)
  await page.goto(link)
  await expect(page.getByRole('button', { name: 'Open demo' })).toBeVisible()
  expect(
    (await page.context().cookies()).some((c) => c.name === demoCookie()),
  ).toBe(false)
  await page.getByRole('button', { name: 'Open demo' }).click()
  await expect(page).toHaveURL(origin + '/preview/faces.html')
  await expect(page.locator('#modes')).toContainText('Compare')
  const cookies = await page.context().cookies()
  const cookie = cookies.find((c) => c.name === demoCookie())!
  expect(cookie.httpOnly).toBe(true)
  expect(cookie.sameSite).toBe('Lax')
  expect(cookie.expires - Date.now() / 1000).toBeGreaterThan(604700)
  expect(cookie.expires - Date.now() / 1000).toBeLessThanOrEqual(604801)
  expect((await page.request.get('/api/album')).status()).toBe(401)
  for (const path of [
    '/preview/keeper.js',
    '/demo',
    '/preview/keeper.html',
    '/preview/faces.html',
  ]) {
    const response = await page.request.get(path)
    expect(response.status()).toBe(200)
    expect(response.headers()['cache-control']).toContain('no-store')
    expect(response.headers()['x-robots-tag']).toContain('noindex')
  }
  const visitor = await browser.newPage()
  try {
    await visitor.goto(link)
    await visitor.getByRole('button', { name: 'Open demo' }).click()
    await expect(visitor.locator('main').getByRole('alert')).toContainText(
      'already used',
    )
    await visitor.goto(origin + '/demo')
    await expect(visitor).toHaveURL(origin + '/access')
  } finally {
    await visitor.close()
  }
  await page.getByRole('link', { name: 'Record keeper', exact: true }).click()
  await expect(page.locator('#year')).toHaveValue('1984')
  await page.getByRole('link', { name: 'Family tree', exact: true }).click()
  await expect(page.locator('h1')).toContainText('Ah Ling')
  await page.getByRole('button', { name: 'End demo' }).click()
  await expect(page).toHaveURL(origin + '/')
  await page.goto('/preview/keeper.html')
  await expect(page).toHaveURL(/\/access\?next=keeper/)
})

test('optional launch consent stays separate and concurrent redemptions grant a single session', async ({
  page,
  request,
}) => {
  const email = emailAddress()
  await page.goto('/demo#tree/ling/shop')
  await page.getByLabel('Email address').fill(email)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Email me a link' }).click()
  await expect(page.getByText('Check your inbox')).toBeVisible()
  expect((await letter(email, 'mail')).text).toContain('/signup#confirm/')
  const token = (await letter(email)).text
    .split('/access#open/')[1]
    .split('\n')[0]
  const confirm = () =>
    request.post(endpoint, {
      headers: { origin },
      data: { action: 'open', token },
    })
  const responses = await Promise.all([confirm(), confirm()])
  expect(responses.map((r) => r.status()).sort()).toEqual([200, 410])
  expect((await responses.find((r) => r.ok())!.json()).path).toBe(
    '/demo#tree/ling/shop',
  )
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Try the full demo' }),
  ).toBeVisible()
})

test('request validation, quiet honeypot, rate limits and unrelated destinations', async ({
  request,
}) => {
  const email = emailAddress()
  const post = (data: object, from = origin) =>
    request.post(endpoint, {
      headers: { origin: from },
      data: { action: 'request', email, ...data },
    })
  expect((await post({}, 'https://example.invalid')).status()).toBe(403)
  expect((await post({ destination: '/album' })).status()).toBe(400)
  expect((await post({ website: 'filled' })).status()).toBe(200)
  await expect(letter(email)).rejects.toMatchObject({ code: 'ENOENT' })
  expect((await post({})).status()).toBe(200)
  expect((await post({})).status()).toBe(429)
})
