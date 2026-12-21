import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import {
  button,
  checkSizes,
  change,
  origin,
  headers,
  owner,
  snapshot,
  endpoint,
} from './private-fixture'
import type { MemberRole } from '../lib/model'

async function invite(page: Page, label: string, role: MemberRole) {
  await button(page, 'Private album settings').click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: 'Invite someone' }).click()
  await page.getByLabel('Who is this for?').fill(label)
  await modal.locator('input[value="' + role + '"]').check()
  await button(page, 'Create invitation').click()
  const link = await modal.getByLabel('Private invitation').inputValue()
  await expect(modal.getByRole('note')).toContainText('only on this computer')
  await expect(
    modal.getByRole('button', { name: 'Copy test invitation' }),
  ).toBeVisible()
  expect(link.startsWith(origin + '/join#')).toBe(true)
  await button(page, 'Done').click()
  await expect(modal).toContainText(label)
  await button(page, 'Close').click()
  return link
}
async function join(page: Page, link: string, title = 'Thank you, Chris') {
  const leaks: string[] = []
  page.on('request', (r) => {
    if (r.url().includes(link.split('#')[1])) leaks.push('link')
  })
  await page.goto(link)
  await button(page, 'Accept invitation').click()
  await expect(page).toHaveURL(origin + '/join')
  const code = await page.getByLabel('My sign-in code').inputValue()
  expect(code.startsWith('LS-')).toBe(true)
  await page.getByRole('link', { name: 'Open album' }).click()
  await expect(
    page.getByRole('heading', { name: title, level: 1 }),
  ).toBeVisible()
  expect(leaks).toEqual([])
  return code
}
test('separate roles, one-use invitations, private access, playback, return codes and revocation', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(110000)
  const errors: string[] = []
  const organizer = await browser.newPage({ baseURL: origin })
  const colleague = await browser.newPage({
    baseURL: origin,
    viewport: { width: 390, height: 844 },
  })
  const boss = await browser.newPage({ baseURL: origin })
  const second = await browser.newPage({ baseURL: origin })
  for (const p of [page, organizer, colleague, boss, second])
    p.on('pageerror', (e) => errors.push(e.message))
  await owner(page)
  const home = await snapshot(page.request)
  const familyPhoto = home.photos[0].id
  await page.goto('/album')
  await button(page, 'Private album settings').click()
  await button(page, 'New album').click()
  await page.getByLabel('Album name', { exact: true }).fill('Thank you, Chris')
  await page
    .getByLabel('Opening message')
    .fill('From our first project to the last Friday lunch, we will miss you.')
  await button(page, 'Create album').click()
  await expect(
    page.getByRole('heading', { name: 'Thank you, Chris' }),
  ).toBeVisible()
  const space = new URL(page.url()).searchParams.get('space')!
  expect(space).toBeTruthy()
  expect(space).not.toBe(home.id)
  expect((await snapshot(page.request, space)).photos).toEqual([])
  // The original home tab still shows only the original album.
  const originalTab = await page.context().newPage()
  await originalTab.goto('/album')
  await expect(originalTab.getByRole('heading', { level: 1 })).toHaveText(
    home.photos[0].title,
  )
  const manage = await invite(page, 'Rae', 'organizer')
  const managerCode = await join(organizer, manage)
  const active = await snapshot(organizer.request)
  expect(active.access.authority).toBe('organizer')
  expect(active.spaces.map((s) => s.id)).toEqual([space])
  expect(active.people).toEqual([])
  expect(active.relationships).toEqual([])
  expect(JSON.stringify(active)).not.toContain(managerCode)
  expect(
    (
      await second.request.post('/api/session', {
        headers,
        data: { invite: manage.split('#')[1] },
      })
    ).status(),
  ).toBe(410)
  expect((await organizer.request.get(endpoint(home.id))).status()).toBe(403)
  expect(
    (await organizer.request.get('/api/media/preview/' + familyPhoto)).status(),
  ).toBe(404)
  expect(
    (await organizer.request.get('/api/export/' + familyPhoto)).status(),
  ).toBe(404)
  await change(
    organizer.request,
    { type: 'invite', label: 'Other', authority: 'organizer' },
    undefined,
    undefined,
    403,
  )
  await change(
    organizer.request,
    { type: 'newAlbum', kind: 'family', title: 'New', dedication: '' },
    undefined,
    undefined,
    403,
  )
  await expect(organizer.getByText('Family tree', { exact: true })).toHaveCount(
    0,
  )
  await expect(
    organizer.getByRole('link', { name: 'Farewell', exact: true }),
  ).toHaveAttribute('aria-current', 'page')
  await expect(button(organizer, 'Add a role')).toBeHidden()
  await organizer.getByText('Organize farewell', { exact: true }).click()
  for (const [title, period, summary] of [
    ['Regional director', '2020–2026', 'Friday lunches.'],
    ['My first manager', '2008–2014', 'You asked what I wanted to learn.'],
  ]) {
    await button(organizer, 'Add a role').click()
    await expect(organizer.getByRole('dialog')).toContainText(
      'Group memories by team',
    )
    await organizer.getByLabel('Role or team').fill(title)
    await organizer.getByLabel('Years together').fill(period)
    await organizer.getByLabel('What do you remember?').fill(summary)
    await button(organizer, 'Save role').click()
    await expect(organizer.getByRole('heading', { name: title })).toBeVisible()
  }
  await organizer.getByRole('link', { name: 'All years' }).click()
  await expect(organizer.locator('.role-group h2')).toHaveText([
    'My first manager',
    'Regional director',
  ])
  const role = (await snapshot(organizer.request)).chapters.find(
    (c) => c.title === 'My first manager',
  )!
  const contributorLink = await invite(organizer, 'Pat', 'contributor')
  const giftLink = await invite(organizer, 'Chris', 'viewer')
  await join(colleague, contributorLink)
  await colleague.getByRole('link', { name: 'My first manager' }).click()
  await button(colleague, 'Add a photo').click()
  await colleague
    .locator('input[type=file]')
    .setInputFiles('public/ah-ling/reunion.webp')
  await colleague.getByLabel('Photo title').fill('Lunch after the launch')
  await colleague.getByLabel('When', { exact: true }).fill('2011')
  await colleague.getByLabel('Photo type').selectOption('scan')
  await colleague.locator('[name=digitized]').fill('2024')
  await expect(colleague.getByLabel('Role or chapter')).toHaveValue(role.id)
  await button(colleague, 'Add to album').click()
  await expect(
    colleague.getByRole('heading', { name: 'Lunch after the launch' }),
  ).toBeVisible()
  const sent = await snapshot(colleague.request)
  const print = sent.photos[0]
  expect(print.chapter_id).toBe(role.id)
  expect(print.digitized).toBe('2024')
  expect(sent.members).toEqual([])
  expect(sent.questions).toEqual([])
  expect(print.mine).toBe(true)
  await change(colleague.request, {
    type: 'edit',
    photo: print.id,
    details: { ...print, caption: 'Pat added this caption.' },
  })
  expect((await snapshot(colleague.request)).photos[0].caption).toBe(
    'Pat added this caption.',
  )
  await change(
    colleague.request,
    { type: 'invite', label: 'X', authority: 'viewer' },
    undefined,
    undefined,
    403,
  )
  const add = await change(
    colleague.request,
    {
      type: 'story',
      photo: print.id,
      marker: null,
      question: null,
      narrator: 'Pat',
      body: 'Our first lunch',
    },
    undefined,
    'ling.mp3',
  )
  await change(
    colleague.request,
    {
      type: 'clip',
      title: 'Everyone waving',
      taken: '2014',
      people: [],
      chapter_id: role.id,
    },
    undefined,
    'watchmaker.mp4',
  )
  const bossCode = await join(boss, giftLink)
  await expect(button(boss, 'Add photo')).toHaveCount(0)
  await expect(button(boss, 'Add a role')).toHaveCount(0)
  await expect(boss.getByText('Our first lunch', { exact: true })).toBeVisible()
  const gift = await snapshot(boss.request)
  expect(gift.access.authority).toBe('viewer')
  expect(gift.clips).toHaveLength(1)
  expect(gift.members).toEqual([])
  expect(gift.spaces).toHaveLength(1)
  await change(
    boss.request,
    {
      type: 'story',
      photo: print.id,
      question: null,
      marker: null,
      body: 'Forbidden',
      narrator: 'Boss',
    },
    undefined,
    undefined,
    403,
  )
  for (const path of [
    '/api/media/original/' + print.id,
    '/api/export/' + print.id,
    '/api/media/clip/' + gift.clips[0].id + '?download',
  ]) {
    expect((await boss.request.get(path)).status()).toBe(403)
  }
  expect(
    (
      await boss.request.get('/api/media/voice/' + add.id, {
        headers: { range: 'bytes=0-98' },
      })
    ).status(),
  ).toBe(206)
  expect(
    (await page.request.get('/api/media/preview/' + print.id)).status(),
  ).toBe(404)
  expect(
    (
      await page.request.get(
        '/api/media/preview/' + print.id + '?space=' + space,
      )
    ).status(),
  ).toBe(200)
  const zip = unzipSync(
    await (
      await page.request.get('/api/export/' + print.id + '?space=' + space)
    ).body(),
  )
  expect(strFromU8(zip['stories.txt'])).toContain('Our first lunch')
  expect(zip['recordings/' + add.id + '.mp3']).toEqual(
    new Uint8Array(await readFile('public/ah-ling/ling.mp3')),
  )
  await checkSizes(boss, info, 'farewell')
  await button(boss, 'Play the tour').click()
  await expect(boss.locator('h1')).toHaveText('My first manager')
  await button(boss, 'Next').click()
  await expect(boss.locator('h1')).toHaveText(print.title)
  await button(boss, 'Play').click()
  await boss.waitForFunction(
    () => document.querySelector('audio')!.currentTime > 0.12,
  )
  await boss.locator('audio').evaluate((el: HTMLAudioElement) => {
    el.currentTime = el.duration - 0.25
  })
  await expect(boss.locator('h1')).toHaveText('Everyone waving')
  await boss.waitForFunction(
    () => document.querySelector('video')!.currentTime > 0.05,
  )
  await button(boss, 'Pause').click()
  await checkSizes(boss, info, 'work-tour')
  await boss.getByRole('link', { name: 'End tour' }).click()
  await second.goto('/album')
  await second.getByLabel('Sign-in code').fill(bossCode)
  await button(second, 'Open album').click()
  await expect(second.getByRole('heading', { level: 1 })).toHaveText(
    'Thank you, Chris',
  )
  await button(second, 'Private album settings').click()
  await button(second, 'Sign out').click()
  await expect(second.getByLabel('Sign-in code')).toBeVisible()
  expect((await second.request.get('/api/album')).status()).toBe(401)
  expect(
    (
      await second.request.post('/api/session', {
        headers,
        data: { code: bossCode },
      })
    ).status(),
  ).toBe(200)
  await organizer.reload()
  await button(organizer, 'Private album settings').click()
  const row = organizer.locator('.member-row').filter({ hasText: 'Chris' })
  await row.getByRole('button', { name: 'Remove access' }).click()
  await button(organizer, 'Confirm removal').click()
  await expect(row).toHaveCount(0)
  expect((await second.request.get('/api/album')).status()).toBe(401)
  expect(
    (await boss.request.get('/api/media/preview/' + print.id)).status(),
  ).toBe(401)
  expect(
    (
      await boss.request.post('/api/session', {
        headers,
        data: { code: bossCode },
      })
    ).status(),
  ).toBe(401)
  expect((await boss.request.get('/api/album')).status()).toBe(401)
  expect(
    (
      await page.request.post(endpoint(space), {
        headers: { ...headers, 'x-album-actor': home.id + '/owner' },
        multipart: {
          data: JSON.stringify({ type: 'person', name: 'Wrong tab' }),
        },
      })
    ).status(),
  ).toBe(409)
  expect(
    (await snapshot(page.request)).photos.every((p) => p.id !== print.id),
  ).toBeTruthy()
  expect(errors).toEqual([])
  for (const p of [organizer, colleague, boss, second, originalTab])
    await p.close()
})

// The first shared photo can be a card. Nobody needs to bring a photo to sign it.
test('one card accepts messages from the organizer and team on a phone', async ({
  page,
  browser,
}) => {
  await owner(page)
  const title = 'Workplace farewell'
  const album = (
    await change(page.request, {
      type: 'newAlbum',
      kind: 'workplace',
      title,
      dedication: '',
    })
  ).id!
  const details = {
    title: 'What you taught us',
    taken: '',
    place: '',
    caption: '',
  }
  await change(page.request, { type: 'add', details }, album, 'shop.webp')
  const { token } = await change(
    page.request,
    { type: 'invite', authority: 'organizer', label: 'Jo' },
    album,
  )
  const phone = () =>
    browser.newPage({
      baseURL: origin,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    })
  const organizer = await phone()
  const colleague = await phone()
  const viewer = await phone()
  try {
    await join(organizer, origin + '/join#' + token, title)
    await expect(button(organizer, 'Invite someone')).toBeInViewport()
    await expect(button(organizer, 'Download album')).toBeInViewport()
    await expect(button(organizer, 'Add a memory')).toBeInViewport()
    await expect(
      organizer.getByRole('link', { name: 'Farewell guide (PDF)' }),
    ).toBeInViewport()
    await organizer.screenshot({
      path: test.info().outputPath('organizer-start.jpg'),
      fullPage: true,
    })
    const write = async (p: Page, name: string, body: string) => {
      await button(p, 'Add a memory').click()
      const modal = p.getByRole('dialog')
      await expect(modal).toContainText(details.title)
      await expect(modal).toContainText(
        'Everyone in this album can see your message.',
      )
      await modal.getByLabel('Your story').fill(body)
      await modal.getByLabel('Your name').fill(name)
      await button(p, 'Save story').click()
      await expect(p.getByText(body, { exact: true })).toBeVisible()
    }
    await write(organizer, 'Jo', 'What a first week.')
    await button(organizer, 'Invite someone').click()
    await organizer.getByLabel('Who is this for?').fill('Chris')
    await organizer.locator('input[value="viewer"]').check()
    await button(organizer, 'Create invitation').click()
    const gift = await organizer.getByLabel('Private invitation').inputValue()
    await button(organizer, 'Invite another').click()
    await expect(organizer.getByLabel('Who is this for?')).toHaveValue('')
    await expect(organizer.locator('input[value="contributor"]')).toBeChecked()
    await expect(organizer.getByLabel('Private invitation')).toHaveCount(0)
    await organizer.getByLabel('Who is this for?').fill('Pat')
    await button(organizer, 'Create invitation').click()
    const invitation = await organizer
      .getByLabel('Private invitation')
      .inputValue()
    expect(invitation).not.toBe(gift)
    await join(colleague, invitation, title)
    await expect(button(colleague, 'Invite someone')).toHaveCount(0)
    await expect(colleague.getByText('What a first week.')).toBeVisible()
    await write(colleague, 'Pat', '多謝你！')
    await organizer.reload()
    await expect(organizer.getByText('多謝你！')).toBeVisible()
    await viewer.clock.install()
    await join(viewer, gift, title)
    await expect(viewer.getByText('多謝你！')).toBeVisible()
    await expect(button(viewer, 'Add a memory')).toHaveCount(0)
    await expect(button(viewer, 'Invite someone')).toHaveCount(0)
    const signup = viewer.getByRole('link', { name: 'Start your own album' })
    await button(viewer, 'Play the tour').click()
    await expect(signup).toHaveCount(0)
    await button(viewer, 'Next').click()
    await expect(viewer.getByRole('link', { name: 'Done' })).toBeVisible()
    await expect(signup).toHaveCount(0)
    await button(viewer, 'Play').click()
    await expect(button(viewer, 'Pause')).toBeVisible()
    await viewer.clock.fastForward(11_000)
    await expect(button(viewer, 'Replay')).toBeVisible()
    await expect(
      viewer.getByText('Want to make your own album?', { exact: false }),
    ).toBeVisible({ timeout: 2400 })
    await expect(signup).toHaveAttribute('href', '/#join')
    await checkSizes(viewer, test.info(), 'tour-end-')
    await expect(signup).toBeInViewport()
    const tab = viewer.waitForEvent('popup')
    await signup.click()
    const form = await tab
    await expect(form).toHaveURL(origin + '/#join')
    await expect(form.getByLabel('Your email address')).toBeInViewport()
    expect(await form.evaluate(() => document.referrer)).toBe('')
    await form.close()
    await button(viewer, 'Replay').click()
    await expect(signup).toHaveCount(0)
    await expect(viewer.locator('.tour-position')).toHaveText('1 of 2')
    await organizer.setViewportSize({ width: 320, height: 620 })
    await expect(organizer.getByText('What a first week.')).toBeVisible()
    expect(
      await organizer.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320)
  } finally {
    await Promise.all([organizer.close(), colleague.close(), viewer.close()])
  }
})
