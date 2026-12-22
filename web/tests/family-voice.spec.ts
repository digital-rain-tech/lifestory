import { test, expect, type Page } from '@playwright/test'
import {
  button,
  change,
  headers,
  origin,
  owner,
  snapshot,
} from './private-fixture'
import type { MemberRole, Story } from '../lib/model'
import { strFromU8, unzipSync } from 'fflate'

const sample = '../preview/voice/toronto.mp3'
const note = {
  type: 'voice',
  narrator: 'Mei',
  subject: 'Wai',
  body: 'The tape',
}
const credit = (at_ms: number, speaker: string, subject: string) => ({
  at_ms,
  speaker,
  subject,
  speaker_id: null,
  subject_id: null,
})
async function invite(
  admin: Page,
  space: string,
  member: Page,
  authority: MemberRole,
) {
  const { token } = await change(
    admin.request,
    { type: 'invite', authority, label: 'Recorder' },
    space,
  )
  expect(
    (
      await member.request.post('/api/session', {
        headers,
        data: { invite: token },
      })
    ).status(),
  ).toBe(200)
}
async function create(admin: Page, kind = 'family') {
  return (
    await change(admin.request, {
      type: 'newAlbum',
      title: 'Our voices',
      kind,
      dedication: '',
    })
  ).id!
}
async function family(admin: Page, space: string) {
  const add = async (name: string) => {
    await change(admin.request, { type: 'person', name }, space)
    return (await snapshot(admin.request, space)).people.find(
      (p) => p.name === name,
    )!.id
  }
  const mei = await add('Mei')
  const wai = await add('Wai')
  await change(
    admin.request,
    { type: 'connect', person: mei, role: 'child', relative: { id: wai } },
    space,
  )
  return { mei, wai }
}
function update(story: Story, photo: string | null, cues: object[]) {
  return {
    type: 'credits',
    version: story.voice!.version,
    story: story.id,
    photo,
    cues,
  }
}
test('a phone recording stays local until sharing and supports speaker changes', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Only the Chromium fixture has a fake microphone.',
  )
  await owner(page)
  const space = await create(page)
  await page.setViewportSize({ width: 375, height: 667 })
  await page.goto('/album?space=' + space + '#roles')
  await button(page, 'Record a story').click()
  await button(page, 'Start recording').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('timer')).toHaveText(/Recording 0:0[1-9]/)
  await button(page, 'Stop recording').click()
  await button(page, 'Listen and choose a part').click()
  await button(page, 'Use whole recording').click()
  await expect(dialog.locator('audio')).toBeVisible()
  expect((await snapshot(page.request, space)).stories).toHaveLength(0)
  await dialog.getByLabel('Who is speaking?').fill('Yan')
  await button(page, 'Share with album').click()
  await expect(dialog).toHaveCount(0)
  const [shared] = (await snapshot(page.request, space)).stories
  expect(shared.voice?.duration_ms).toBeGreaterThan(500)
  await button(page, 'Speakers and photo').click()
  await expect(
    dialog.getByRole('button', { name: /Mark a change/ }),
  ).toBeVisible()
})
test('a recorder, speaker and subject are independent, even without a tree or photograph', async ({
  page,
  browser,
}) => {
  await owner(page)
  const space = await create(page)
  const other = await create(page)
  const work = await create(page, 'workplace')
  const member = await browser.newPage({ baseURL: origin })
  const viewer = await browser.newPage({ baseURL: origin })
  const keeper = await browser.newPage({ baseURL: origin })
  try {
    await invite(page, space, member, 'contributor')
    await invite(page, space, viewer, 'viewer')
    await invite(page, space, keeper, 'organizer')
    const load = async () => snapshot(viewer.request)
    await change(viewer.request, note, undefined, sample, 403)
    await change(page.request, note, work, sample, 403)
    await change(member.request, note, undefined, undefined, 400)
    const { id } = await change(member.request, note, undefined, sample)
    const initial = await load()
    expect(initial.photos).toEqual([])
    expect(initial.people).toEqual([])
    expect(initial.stories[0]).toMatchObject({
      id,
      photo_id: null,
      narrator: 'Mei',
      mine: false,
      voice: { cues: [credit(0, 'Mei', 'Wai')] },
    })
    expect(initial.stories[0].voice!.duration_ms).toBeGreaterThan(3000)
    expect((await snapshot(member.request)).stories[0].mine).toBe(true)
    const original = await viewer.request.get('/api/media/voice/' + id)
    expect(original.status()).toBe(200)
    const { mei, wai } = await family(page, space)
    const wrong = await family(page, other)
    const picture = async (a: string) =>
      (
        await change(
          page.request,
          {
            type: 'add',
            details: {
              title: 'A much older photo',
              place: 'Toronto',
              taken: '1985',
              caption: '',
            },
          },
          a,
          'toronto.webp',
        )
      ).id!
    const photo = await picture(space)
    const another = await picture(other)
    const before = (await load()).stories[0]
    const cue1 = { ...credit(0, '', ''), speaker_id: mei, subject_id: wai }
    const cue2 = { ...credit(2150, '', ''), speaker_id: wai, subject_id: mei }
    const edit = update(before, photo, [cue1, cue2])
    await change(member.request, edit, undefined, undefined, 403)
    await change(viewer.request, edit, undefined, undefined, 403)
    await change(page.request, edit, work, undefined, 403)
    await change(page.request, edit, other, undefined, 409)
    await change(
      page.request,
      { ...edit, photo: another },
      space,
      undefined,
      404,
    )
    await change(
      page.request,
      { ...edit, cues: [{ ...cue1, speaker_id: wrong.mei }] },
      space,
      undefined,
      409,
    )
    for (const cues of [
      [],
      [cue2],
      [cue1, cue1],
      [cue1, { ...cue2, at_ms: before.voice!.duration_ms }],
      [{ ...cue1, speaker: 'Not the same' }],
    ]) {
      await change(page.request, { ...edit, cues }, space, undefined, 400)
    }
    expect((await load()).stories[0]).toEqual(before)
    await change(keeper.request, edit)
    const saved = (await load()).stories[0]
    expect(saved).toMatchObject({
      photo_id: photo,
      marker_id: null,
      id,
      voice: { cues: [cue1, cue2] },
    })
    expect(saved.voice?.version).not.toBe(before.voice?.version)
    await change(page.request, edit, space, undefined, 409)
    await change(page.request, update(saved, null, [cue1, cue2]), space)
    const restored = await load()
    expect(restored.stories).toHaveLength(1)
    expect(restored.stories[0]).toMatchObject({
      id,
      photo_id: null,
      voice: { cues: [cue1, cue2] },
    })
    expect(
      await (await viewer.request.get('/api/media/voice/' + id)).body(),
    ).toEqual(await original.body())
    expect((await snapshot(page.request, other)).stories).toEqual([])
    const download = await page.request.get(
      '/api/album/download?space=' + space,
    )
    expect(download.status()).toBe(200)
    const archive = unzipSync(await download.body())
    const json = strFromU8(archive['album.json'])
    const messages = JSON.parse(json).messages
    expect(messages).toHaveLength(1)
    expect(messages[0].narrator).toBe('Mei')
    expect(messages[0].about).toBe('Wai')
    expect(messages[0].body).toContain('0:02 · Wai speaking · About Mei')
    expect(json).not.toContain(saved.voice!.version)
    expect(strFromU8(archive['index.html'])).toContain('Wai speaking')
    expect(Buffer.from(archive[messages[0].recording.file])).toEqual(
      await original.body(),
    )
  } finally {
    await Promise.all([member.close(), viewer.close(), keeper.close()])
  }
})

test('a keeper can record first and mark who speaks, a viewer finds the right passage on a phone', async ({
  page,
  browser,
}) => {
  await owner(page)
  const space = await create(page)
  const viewer = await browser.newPage({
    baseURL: origin,
    viewport: { width: 390, height: 844 },
  })
  await invite(page, space, viewer, 'viewer')
  await page.setViewportSize({ width: 375, height: 667 })
  const url = '/album?space=' + space + '#roles'
  const dialog = page.getByRole('dialog')
  await page.goto(url)
  await button(page, 'Record a story').click()
  await expect(button(page, 'Start recording')).toBeVisible()
  await dialog
    .locator('input[type=file]')
    .setInputFiles('public/preview/voice/toronto.mp3')
  await expect(button(page, 'Share with album')).toBeDisabled()
  await button(page, 'Use whole recording').click()
  await dialog.getByLabel('Who is speaking?').fill('Wai')
  await dialog.getByLabel('Who is it about?').fill('Mei')
  await dialog.getByLabel('Add a note').fill('The two rings')
  await button(page, 'Share with album').click()
  await expect(dialog).toHaveCount(0)
  await viewer.goto('/album')
  await expect(viewer.getByText('Wai speaking')).toBeVisible()
  await expect(viewer.getByText('About Mei', { exact: true })).toBeVisible()
  await expect(button(viewer, 'Record a story')).toHaveCount(0)
  await expect(button(viewer, 'Show tree')).toHaveCount(0)
  await expect(button(viewer, 'Speakers and photo')).toHaveCount(0)
  const { mei, wai } = await family(page, space)
  await page.reload()
  await button(page, 'Speakers and photo').click()
  const speaker = dialog.getByRole('combobox', { name: 'Speaking' })
  const subject = dialog.getByRole('combobox', { name: 'About' })
  await speaker.selectOption(wai)
  await subject.selectOption(mei)
  const audio = dialog.locator('audio')
  await audio.evaluate(async (a: HTMLAudioElement) => {
    await a.play()
    a.pause()
    a.currentTime = 2.45
  })
  const mark = dialog.getByRole('button', { name: 'Mark a change at 0:02' })
  await expect(mark).toBeEnabled()
  await mark.click()
  await speaker.selectOption(mei)
  await subject.selectOption(wai)
  await button(page, 'Save recording details').click()
  await expect(dialog).toHaveCount(0)
  await viewer.reload()
  await button(viewer, 'Find a voice').click()
  const search = viewer.locator('.voice-search')
  await search.getByRole('searchbox').fill('Mei')
  await expect(search.locator('article')).toHaveCount(1)
  await expect(search.getByText('Mei speaking')).toBeVisible()
  await expect(search.getByText('Starts at 0:02')).toBeVisible()
  await search.getByRole('button', { name: 'Told by' }).click()
  await expect(search.locator('article')).toHaveCount(1)
  await expect(search.getByText('Starts at 0:02')).toBeVisible()
  const found = search.locator('audio')
  await found.evaluate(async (a: HTMLAudioElement) => {
    await a.play()
  })
  await expect
    .poll(() => found.evaluate((a: HTMLAudioElement) => a.currentTime))
    .toBeGreaterThan(2.4)
  await expect(search.getByText('Mei speaking')).toBeVisible()
  await search.getByRole('button', { name: 'Show tree' }).click()
  await expect(search.locator('[data-speaking=true]')).toHaveText('Mei')
  await expect(search.locator('[data-subject=true]')).toHaveText('Wai')
  await expect(search.locator('.voice-tree > li > .voice-relative')).toHaveText(
    'Mei',
  )
  await search.getByRole('button', { name: 'Hear Wai from 0:00' }).click()
  await expect(search.locator('[data-speaking=true]')).toHaveText('Wai')
  await expect(search.locator('[data-subject=true]')).toHaveText('Mei')
  await search.getByRole('button', { name: 'Hear Mei from 0:02' }).click()
  await expect(search.locator('[data-speaking=true]')).toHaveText('Mei')
  await expect
    .poll(() => found.evaluate((a: HTMLAudioElement) => a.currentTime))
    .toBeGreaterThan(2.4)
  await search.getByRole('button', { name: 'Hide tree' }).click()
  await expect(search.locator('.voice-tree')).toHaveCount(0)
  expect(
    await found.evaluate(
      (a: HTMLAudioElement) => !a.paused && a.currentTime > 2.4,
    ),
  ).toBe(true)
  await search.getByRole('button', { name: 'About' }).click()
  await expect(search.getByText('Wai speaking')).toBeVisible()
  await expect(search.getByText('About Mei')).toBeVisible()
  await button(viewer, 'Close').click()
  await button(viewer, 'Play the tour').click()
  await expect(
    viewer.getByRole('heading', { name: 'Voice story' }),
  ).toBeVisible()
  await button(viewer, 'Show tree').click()
  await expect(viewer.locator('[data-speaking=true]')).toHaveText('Wai')
  await viewer
    .locator('audio')
    .evaluate((a: HTMLAudioElement) => (a.currentTime = 3))
  await expect(viewer.locator('[data-speaking=true]')).toHaveText('Mei')
  await expect(viewer.locator('[data-subject=true]')).toHaveText('Wai')
  for (const w of [390, 320]) {
    await viewer.setViewportSize({ width: w, height: 700 })
    expect(
      await viewer.evaluate(
        () => innerWidth >= document.documentElement.scrollWidth,
      ),
    ).toBe(true)
  }
  await viewer.goto('/album#tree/' + mei)
  await expect(
    viewer.getByRole('region', { name: 'Memories of Mei' }),
  ).toBeVisible()
  await expect(viewer.getByText('Mei speaking')).toBeVisible()
  await expect(viewer.getByText('About Wai')).toBeVisible()
  await viewer
    .locator('.memory-leaf audio')
    .evaluate(async (a: HTMLAudioElement) => {
      await a.play()
    })
  await expect
    .poll(() =>
      viewer
        .locator('.memory-leaf audio')
        .evaluate((a: HTMLAudioElement) => a.currentTime),
    )
    .toBeGreaterThan(2.4)
  await viewer.close()
})
