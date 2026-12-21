import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from '@playwright/test'
import { readFile, readdir, mkdir, rename, rmdir } from 'node:fs/promises'
import { join } from 'node:path'
import {
  button,
  change,
  checkSizes,
  headers,
  origin,
  owner,
  snapshot,
} from './private-fixture'
import type { MemberRole } from '../lib/model'

const media = (album: string, id: string) =>
  join(process.env.LIFESTORY_TEST_MEDIA!, 'v1', album, id)
const details = {
  title: 'The last team lunch',
  taken: '2018',
  place: 'Hong Kong',
  caption: 'A long lunch.',
}
const remove = (item: string, id: string) => ({ type: 'delete', item, id })
const reply = (photo: string, body: string) => ({
  type: 'story',
  photo,
  body,
  narrator: 'Sam',
  question: null,
  marker: null,
})
const workplace = async (p: Page) => {
  await owner(p)
  return (
    await change(p.request, {
      type: 'newAlbum',
      title: 'For Chris',
      dedication: '',
      kind: 'workplace',
    })
  ).id!
}
async function member(
  root: Page,
  album: string,
  p: Page,
  authority: MemberRole,
) {
  const { token, id } = await change(
    root.request,
    { type: 'invite', label: 'Sam', authority },
    album,
  )
  const res = await p.request.post('/api/session', {
    headers,
    data: { invite: token },
  })
  expect(res.status()).toBe(200)
  return { id: id!, code: (await res.json()).returnCode }
}
const deny = async (api: APIRequestContext, data: object) =>
  change(api, data, undefined, undefined, 403)
async function confirm(p: Page, kind: string) {
  const dialog = p.getByRole('dialog')
  await expect(dialog).toContainText('You can’t undo it')
  await dialog
    .getByRole('button', { name: 'Delete ' + kind, exact: true })
    .click()
  await expect(dialog).toHaveCount(0)
}
test('same-name coworkers control their own files and replies from any device', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(100000)
  const album = await workplace(page)
  const phone = () =>
    browser.newPage({
      baseURL: origin,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    })
  const [lead, pat, jay, second, boss] = await Promise.all(
    Array.from({ length: 5 }, phone),
  )
  const errors: string[] = []
  for (const p of [lead, pat, jay, second, boss])
    p.on('pageerror', (e) => errors.push(e.message))
  try {
    const guide = '/api/album/guide'
    expect((await boss.request.get(guide)).status()).toBe(401)
    expect((await page.request.get(guide)).status()).toBe(403)
    await member(page, album, lead, 'organizer')
    const patAccount = await member(page, album, pat, 'contributor')
    await member(page, album, jay, 'contributor')
    await member(page, album, boss, 'viewer')
    expect((await boss.request.get(guide)).status()).toBe(403)
    expect((await pat.request.get(guide)).status()).toBe(200)
    const file = await lead.request.get(guide)
    expect(file.headers()['content-type']).toBe('application/pdf')
    expect(file.headers()['cache-control']).toContain('no-store')
    expect(
      (await file.body()).equals(
        await readFile('guides/Workplace-farewell.pdf'),
      ),
    ).toBe(true)
    const home = await snapshot(page.request)
    await deny(page.request, remove('photo', home.photos[0].id))
    await deny(lead.request, remove('photo', home.photos[0].id))
    const chapter = (
      await change(lead.request, {
        type: 'chapter',
        chapter: null,
        title: 'First team',
        period: '2012–2019',
        summary: '',
      })
    ).id!
    const photo = (
      await change(
        pat.request,
        {
          type: 'add',
          details: { ...details, chapter_id: chapter, created_by: null },
        },
        undefined,
        'shop.webp',
      )
    ).id!
    const clip = (
      await change(
        pat.request,
        { type: 'clip', title: 'Team audio', people: [], chapter_id: chapter },
        undefined,
        'ling.mp3',
      )
    ).id!
    const msg = (
      await change(
        jay.request,
        reply(photo, 'Thanks for the stories'),
        undefined,
        'ling.mp3',
      )
    ).id!
    const text = (await change(pat.request, reply(photo, 'We’ll miss you.')))
      .id!
    const profile = await snapshot(jay.request)
    expect(profile.photos[0].mine).toBe(false)
    expect(profile.stories.find((s) => s.id === msg)?.mine).toBe(true)
    expect(profile.stories.find((s) => s.id === text)?.mine).toBe(false)
    expect(JSON.stringify(profile)).not.toContain('created_by')
    expect(JSON.stringify(profile)).not.toContain(patAccount.id)
    for (const action of [
      {
        type: 'edit',
        photo,
        details: { ...details, title: 'Wrong', mine: true },
      },
      { type: 'editClip', clip, title: 'Wrong', people: [] },
      { type: 'amend', story: text, body: 'Wrong', narrator: 'Sam' },
      remove('photo', photo),
      remove('clip', clip),
      remove('story', text),
      remove('chapter', chapter),
    ])
      await deny(jay.request, action)
    await deny(pat.request, remove('story', msg))
    await deny(boss.request, remove('story', msg))
    await deny(boss.request, {
      type: 'amend',
      story: msg,
      body: 'Wrong',
      narrator: 'Sam',
    })
    expect((await readdir(media(album, photo))).sort()).toEqual([
      'original',
      'preview',
      'thumbnail',
    ])
    expect(await readdir(media(album, clip))).toEqual(['clip'])
    expect(await readdir(media(album, msg))).toEqual(['voice'])
    for (const p of [lead, pat, jay, boss]) {
      await p.goto('/album')
      await expect(
        p.getByRole('heading', { name: details.title }),
      ).toBeVisible()
    }
    await expect(
      lead.getByRole('link', { name: 'Farewell guide (PDF)' }),
    ).toHaveAttribute('href', guide)
    await expect(
      boss.getByRole('link', { name: 'Farewell guide (PDF)' }),
    ).toHaveCount(0)
    await expect(button(lead, 'Delete message')).toHaveCount(2)
    await expect(button(jay, 'Edit message')).toHaveCount(1)
    await expect(button(jay, 'Delete photo')).toHaveCount(0)
    await expect(button(jay, 'Edit clip')).toHaveCount(0)
    await expect(
      boss.getByRole('button', { name: /^(Edit|Delete) / }),
    ).toHaveCount(0)
    await checkSizes(pat, info, 'own')
    const help = await pat.locator('.album-help').evaluate((el) => {
      const [settings, guide] = Array.from(el.children, (child) =>
        child.getBoundingClientRect(),
      )
      return {
        height: Math.min(settings.height, guide.height),
        separate: settings.right <= guide.left || settings.bottom <= guide.top,
      }
    })
    expect(help.height).toBeGreaterThanOrEqual(44)
    expect(help.separate).toBe(true)
    await button(pat, 'Edit photo').click()
    await pat.getByLabel('Photo title').fill('Last lunch on the terrace')
    await button(pat, 'Save changes').click()
    await expect(
      pat.getByRole('heading', { name: 'Last lunch on the terrace' }),
    ).toBeVisible()
    await button(pat, 'Edit clip').click()
    await pat.getByLabel('Clip title').fill('Terrace recording')
    await button(pat, 'Save changes').click()
    await expect(
      pat.getByRole('heading', { name: 'Terrace recording' }),
    ).toBeVisible()
    await button(pat, 'Delete message').click()
    await expect(pat.getByRole('dialog')).toContainText('We’ll miss you.')
    await button(pat, 'Cancel').click()
    expect((await snapshot(pat.request)).stories).toHaveLength(2)
    await button(pat, 'Delete message').click()
    await confirm(pat, 'message')
    await expect(pat.getByText('We’ll miss you.')).toHaveCount(0)
    await expect(pat.getByText('Thanks for the stories')).toBeVisible()
    await lead.reload()
    await button(lead, 'Edit clip').click()
    await lead.getByLabel('Clip title').fill('Farewell to the team')
    await button(lead, 'Save changes').click()
    await expect(
      lead.getByRole('heading', { name: 'Farewell to the team' }),
    ).toBeVisible()
    await button(lead, 'Delete role').click()
    await confirm(lead, 'role')
    const unassigned = await snapshot(lead.request)
    expect(unassigned.chapters).toHaveLength(0)
    expect(unassigned.photos[0].chapter_id).toBeNull()
    expect(unassigned.clips[0].chapter_id).toBeNull()
    expect(
      (
        await second.request.post('/api/session', {
          headers,
          data: { code: patAccount.code },
        })
      ).status(),
    ).toBe(200)
    await second.goto('/album')
    await button(second, 'Delete clip').click()
    await confirm(second, 'clip')
    expect(await readdir(media(album, clip))).toEqual([])
    await button(second, 'Delete photo').click()
    await expect(second.getByRole('dialog')).toContainText(
      'Last lunch on the terrace',
    )
    await expect(second.getByRole('dialog')).toContainText(
      'Messages in All years',
    )
    await checkSizes(second, info, 'confirmation')
    await confirm(second, 'photo')
    expect(await readdir(media(album, photo))).toEqual([])
    expect(
      (await lead.request.get('/api/media/preview/' + photo)).status(),
    ).toBe(404)
    expect((await lead.request.get('/api/media/clip/' + clip)).status()).toBe(
      404,
    )
    expect((await jay.request.get('/api/media/voice/' + msg)).status()).toBe(
      200,
    )
    await expect(
      second.getByRole('heading', { name: 'Messages' }),
    ).toBeVisible()
    await expect(button(second, 'Delete message')).toHaveCount(0)
    await jay.reload()
    await button(jay, 'Edit message').click()
    await jay.locator('textarea[name=body]').fill('Thank you for everything.')
    await button(jay, 'Save changes').click()
    await expect(jay.getByText('Thank you for everything.')).toBeVisible()
    await boss.reload()
    await button(boss, 'Play the tour').click()
    await expect(boss.locator('h1')).toHaveText('Team message')
    await expect(boss.getByText('Thank you for everything.')).toBeVisible()
    await lead.goto('/album#stories')
    await lead.reload()
    await expect(lead.getByText('Thank you for everything.')).toBeVisible()
    await button(lead, 'Delete message').click()
    await confirm(lead, 'message')
    expect((await snapshot(pat.request)).stories).toHaveLength(0)
    expect(await readdir(media(album, msg))).toEqual([])
    expect((await lead.request.get('/api/media/voice/' + msg)).status()).toBe(
      404,
    )
    expect(errors).toEqual([])
  } finally {
    await Promise.all([lead, pat, jay, second, boss].map((p) => p.close()))
  }
})

test('a failed storage deletion stays queued and a later visit retries only those files', async ({
  page,
}) => {
  const album = await workplace(page)
  const photo = (
    await change(page.request, { type: 'add', details }, album, 'shop.webp')
  ).id!
  const dir = media(album, photo)
  const path = join(dir, 'preview')
  // An empty directory at the file path simulates a failure in our isolated store.
  await rename(path, join(dir, 'held'))
  await mkdir(path)
  const deleted = await change(page.request, remove('photo', photo), album)
  expect(deleted.cleanupPending).toBe(true)
  expect(
    (
      await page.request.get('/api/media/preview/' + photo + '?space=' + album)
    ).status(),
  ).toBe(404)
  expect((await readdir(dir)).sort()).toEqual(['held', 'preview'])
  await rmdir(path)
  await rename(join(dir, 'held'), path)
  expect((await snapshot(page.request, album)).photos).toHaveLength(0)
  await expect.poll(() => readdir(dir)).toEqual([])
  const next = (
    await change(page.request, { type: 'add', details }, album, 'shop.webp')
  ).id!
  expect(next).not.toBe(photo)
  await change(page.request, remove('photo', photo), album, undefined, 403)
  expect((await readdir(media(album, next))).sort()).toEqual([
    'original',
    'preview',
    'thumbnail',
  ])
})

test('organizers can retire a question or a photo while answers and access are kept separate', async ({
  page,
  browser,
}) => {
  const album = await workplace(page)
  const lead = await browser.newPage({ baseURL: origin })
  const colleague = await browser.newPage({ baseURL: origin })
  const replacement = await browser.newPage({ baseURL: origin })
  try {
    const photo = (
      await change(page.request, { type: 'add', details }, album, 'shop.webp')
    ).id!
    await member(page, album, lead, 'organizer')
    const { id } = await member(page, album, colleague, 'contributor')
    await deny(colleague.request, remove('photo', photo))
    const tag = (
      await change(lead.request, {
        type: 'tag',
        photo,
        marker: null,
        point: { x: 0.5, y: 0.25 },
        name: 'Sam',
      })
    ).id!
    const question = (
      await change(lead.request, {
        type: 'ask',
        photo,
        marker: tag,
        prompt: 'Who was there?',
      })
    ).id!
    const story = (
      await change(colleague.request, {
        ...reply(photo, 'I was there.'),
        marker: tag,
      })
    ).id!
    await change(lead.request, { type: 'link', question, share: true })
    await lead.goto('/album#photo/' + photo)
    await button(lead, 'Edit question').click()
    await lead.locator('[name=prompt]').fill('Which team was there?')
    await button(lead, 'Save question').click()
    await expect(lead.getByText('Which team was there?')).toBeVisible()
    expect((await snapshot(lead.request)).questions[0].expires_at).toBeNull()
    await button(lead, 'Delete question').click()
    await confirm(lead, 'question')
    expect((await snapshot(lead.request)).questions).toHaveLength(0)
    await change(lead.request, { type: 'revoke', member: id })
    await change(
      colleague.request,
      remove('story', story),
      undefined,
      undefined,
      401,
    )
    await member(page, album, replacement, 'contributor')
    await deny(replacement.request, remove('story', story))
    await change(lead.request, {
      type: 'amend',
      story,
      narrator: 'Sam',
      body: 'All of us.',
    })
    await button(lead, 'Photo details').click()
    await button(lead, 'Delete photo').click()
    await confirm(lead, 'photo')
    await expect(lead.getByText('All of us.')).toBeVisible()
    const remaining = await snapshot(replacement.request)
    expect(remaining.photos).toHaveLength(0)
    expect(remaining.stories[0]).toMatchObject({
      id: story,
      mine: false,
      photo_id: null,
      marker_id: null,
    })
    await change(lead.request, remove('person', remaining.people[0].id))
    expect((await snapshot(replacement.request)).stories).toHaveLength(1)
  } finally {
    await Promise.all([lead, colleague, replacement].map((p) => p.close()))
  }
})

test('a contributor writes a farewell message without a photo; family albums keep stories on photos', async ({
  page,
  browser,
}) => {
  const album = await workplace(page)
  const sam = await browser.newPage({
    baseURL: origin,
    viewport: { width: 390, height: 844 },
  })
  const viewer = await browser.newPage({ baseURL: origin })
  try {
    await member(page, album, sam, 'contributor')
    await member(page, album, viewer, 'viewer')
    await sam.goto('/album')
    await expect(sam.getByText('Write a message or add a photo')).toBeVisible()
    await button(sam, 'Write a message').click()
    const dialog = sam.getByRole('dialog', { name: 'Write a message' })
    await expect(dialog).toContainText('Everyone in this album can see')
    await dialog.screenshot({
      path: test.info().outputPath('message-form.png'),
    })
    await dialog.getByLabel('Your story').fill('Thank you for every Friday.')
    await dialog.getByLabel('Your name').fill('Sam')
    await dialog.getByRole('button', { name: 'Save message' }).click()
    await expect(dialog).toHaveCount(0)
    const messages = sam.locator('.kept-messages')
    await expect(messages).toContainText('Thank you for every Friday.')
    await expect(messages.getByText('Edit message')).toBeVisible()
    await sam.screenshot({
      path: test.info().outputPath('message-390.png'),
      fullPage: true,
    })
    const saved = (await snapshot(sam.request)).stories
    expect(saved).toHaveLength(1)
    expect(saved[0].photo_id).toBeNull()

    await viewer.goto('/album')
    await expect(viewer.locator('.kept-messages')).toContainText(
      'Thank you for every Friday.',
    )
    await expect(button(viewer, 'Write a message')).toHaveCount(0)
    await deny(viewer.request, { type: 'message', narrator: 'V', body: 'No' })

    await change(page.request, { type: 'add', details }, album, 'shop.webp')
    await sam.reload()
    await expect(button(sam, 'Add a memory')).toBeInViewport()
    await expect(button(sam, 'Write a message')).toHaveCount(0)
    await expect(sam.locator('.kept-messages')).toContainText(
      'Thank you for every Friday.',
    )
    // The owner's default album is a family album.
    await deny(page.request, { type: 'message', narrator: 'Mum', body: 'No' })
  } finally {
    await Promise.all([sam, viewer].map((p) => p.close()))
  }
})
