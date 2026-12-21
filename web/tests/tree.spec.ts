import { test, expect } from '@playwright/test'
import {
  button,
  checkSizes,
  change,
  headers,
  origin,
  owner,
  snapshot,
} from './private-fixture'

test('review a family draft and follow shared memories by event year, as editor and viewer', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(75000)
  page.setDefaultTimeout(9000)
  const guest = await browser.newPage({
    baseURL: origin,
    viewport: { width: 390, height: 844 },
  })
  guest.setDefaultTimeout(9000)
  const errors: string[] = []
  for (const p of [page, guest])
    p.on('pageerror', (e) => errors.push(e.message))
  const api = page.request
  await owner(page)
  const space = (
    await change(api, {
      type: 'newAlbum',
      kind: 'family',
      title: 'Lee memories',
      dedication: '',
    })
  ).id!
  const url = '/album?space=' + space + '#tree'
  await page.goto(url)
  await button(page, 'Review a draft').click()
  const links = [
    { from: 'Mei', kind: 'parent', to: 'Ling' },
    { from: 'Ming', kind: 'parent', to: 'Ling' },
    { from: 'Mei', kind: 'partner', to: 'Ming' },
    { from: 'Ling', kind: 'sibling', to: 'Wai' },
    { from: 'Ling', kind: 'parent', to: 'Yan' },
    { from: 'Yan', kind: 'parent', to: 'Sam' },
  ]
  await page.getByLabel('Draft JSON').fill(JSON.stringify({ links }))
  await button(page, 'Review names & connections').click()
  await expect(page.getByRole('dialog')).toContainText('Ling')
  expect((await snapshot(api, space)).people).toEqual([])
  await button(page, 'Save 6 connections').click()
  await expect(page.locator('.tree-reader h2')).toHaveText('Mei')
  const album = await snapshot(api, space)
  expect(album.people).toHaveLength(6)
  expect(album.relationships).toHaveLength(6)
  const id = (name: string) => album.people.find((p) => p.name === name)!.id
  const ling = id('Ling'),
    ming = id('Ming'),
    wai = id('Wai')
  await change(
    api,
    {
      type: 'connect',
      person: id('Sam'),
      role: 'child',
      relative: { id: ling },
    },
    space,
    undefined,
    409,
  )
  await change(
    api,
    {
      type: 'importTree',
      draft: { links: [{ from: 'May', kind: 'parent', to: 'Ling' }] },
      matches: [
        { name: 'May', id: null },
        { name: 'Ling', id: null },
      ],
    },
    space,
    undefined,
    409,
  )
  expect((await snapshot(api, space)).people).toHaveLength(6)
  async function add(
    file: string,
    title: string,
    taken: string,
    people: [string, number, number][],
  ) {
    const details = {
      title,
      taken,
      place: 'Hong Kong',
      caption: 'A family photograph',
      format: 'scan',
      digitized: '2023',
    }
    const photo = (
      await change(api, { type: 'add', details }, space, file + '.webp')
    ).id!
    for (const [name, x, y] of people)
      await change(
        api,
        { type: 'tag', photo, marker: null, point: { x, y }, name },
        space,
      )
    return photo
  }
  const shop = await add('shop', 'At the counter', 'July 1984', [
    ['Ling', 0.297, 0.417],
    ['Ming', 0.782, 0.364],
  ])
  await change(
    api,
    {
      type: 'story',
      photo: shop,
      marker: null,
      question: null,
      narrator: 'Ling',
      body: 'He never changed the clock.',
    },
    space,
    'ling.mp3',
  )
  const roof = await add('roof', 'Up on the roof', '1970s', [
    ['Ling', 0.37, 0.428],
    ['Mei', 0.617, 0.342],
  ])
  await add('window', 'Still listening', '2025', [
    ['Ling', 0.394, 0.456],
    ['Sam', 0.596, 0.451],
  ])
  const film = {
    type: 'clip',
    title: 'In the shop',
    taken: '1986',
    place: 'Kowloon',
    people: [ling, ming, wai],
  }
  await change(api, film, space, 'watchmaker.mp4')
  const another = (
    await change(api, {
      type: 'newAlbum',
      kind: 'family',
      title: 'Other household',
      dedication: '',
    })
  ).id!
  await change(api, film, another, 'watchmaker.mp4', 400)
  expect((await snapshot(api, another)).clips).toEqual([])
  // Each access scope stays local to one request, including concurrent reads.
  await Promise.all(
    Array.from({ length: 8 }, async (_, i) => {
      const result = await snapshot(api, i % 2 ? space : another)
      expect(result.photos).toHaveLength(i % 2 ? 3 : 0)
      expect(result.people).toHaveLength(i % 2 ? 6 : 0)
    }),
  )
  await page.goto(url + '/' + ling)
  await page.reload()
  const strip = page.locator('.time-strip button')
  await expect(strip).toHaveText(['1970s', 'July 1984', '1986', '2025'])
  await expect(page.locator('.tree-print')).toContainText('Up on the roof')
  await expect(page.locator('.tree-node.core img')).toHaveAttribute(
    'src',
    new RegExp(roof),
  )
  await button(page, 'Next memory').click()
  await expect(page.locator('.tree-quote')).toContainText(
    'He never changed the clock.',
  )
  await expect(page.locator('.tree-node.core img')).toHaveAttribute(
    'src',
    new RegExp(shop),
  )
  await expect(page.locator('.other-faces')).toContainText('Ming')
  await checkSizes(page, info, 'tree')
  await page
    .getByRole('combobox', { name: 'With', exact: true })
    .selectOption(ming)
  await expect(strip).toHaveText(['July 1984', '1986'])
  await button(page, 'Through the years').click()
  await expect(page.locator('h1')).toHaveText('At the counter')
  await expect(page.locator('.tour-position')).toHaveText('1 of 2')
  await page.waitForFunction(
    () => document.querySelector('audio')!.currentTime > 0.05,
  )
  await button(page, 'Next').click()
  await expect(page.locator('h1')).toHaveText('In the shop')
  await expect(button(page, 'Play')).toBeVisible()
  await page.getByRole('link', { name: 'Done' }).click()
  await expect(page.locator('.tree-reader h2')).toHaveText('Ling')
  await button(page, 'Find someone').click()
  await page.getByLabel('Find a person').fill('Mi')
  await page.getByRole('dialog').getByRole('link', { name: /Ming/ }).click()
  await expect(page.locator('.tree-reader h2')).toHaveText('Ming')
  await page.locator('.tree-node.direct').filter({ hasText: 'Ling' }).click()
  await expect(page.locator('.tree-print')).toContainText('Up on the roof')
  const invite = await change(
    api,
    { type: 'invite', authority: 'viewer', label: 'A family reader' },
    space,
  )
  const accept = await guest.request.post('/api/session', {
    headers,
    data: { invite: invite.token },
  })
  expect(accept.status()).toBe(200)
  await guest.goto('/album')
  await guest.getByRole('link', { name: 'Family tree' }).click()
  await guest.goto('/album#tree/' + ling)
  await expect(guest.locator('.tree-reader h2')).toHaveText('Ling')
  await expect(button(guest, 'Edit tree')).toHaveCount(0)
  await expect(guest.getByRole('link', { name: 'Add a relative' })).toHaveCount(
    0,
  )
  await guest.locator('.tree-print').click()
  await expect(guest.locator('h1')).toHaveText('Up on the roof')
  await guest.getByRole('link', { name: 'End tour' }).click()
  await button(guest, 'Take a tour').click()
  await expect(button(guest, 'Pause')).toBeVisible()
  await guest.getByRole('link', { name: 'Explore tree' }).click()
  await expect(guest.getByRole('link', { name: /Resume tour/ })).toBeVisible()
  await guest.getByRole('link', { name: /Resume tour/ }).click()
  await guest.getByRole('link', { name: 'End tour' }).click()
  const relation = album.relationships.find((r) => r.kind === 'sibling')!
  await change(
    guest.request,
    { type: 'disconnect', relationship: relation.id },
    undefined,
    undefined,
    403,
  )
  await button(page, 'Edit tree').click()
  await button(page, 'Disconnect Wai').click()
  await button(page, 'Remove connection').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const saved = await snapshot(api, space)
  expect(saved.relationships).toHaveLength(5)
  expect(saved.people).toHaveLength(6)
  expect(saved.clips[0].people).toContain(wai)
  expect(saved.photos.find((p) => p.id === shop)?.digitized).toBe('2023')
  expect(errors).toEqual([])
  await guest.close()
})
