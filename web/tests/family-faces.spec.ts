import { expect, test, type Page } from '@playwright/test'
import {
  button,
  change,
  headers,
  owner,
  snapshot,
  origin,
} from './private-fixture'
import { familyIndex } from '../lib/family'
import type { Album, MemberRole } from '../lib/model'
import type { FaceDecision } from '../lib/actions'

async function sample(page: Page) {
  await owner(page)
  const api = page.request
  const space = (
    await change(api, {
      type: 'newAlbum',
      kind: 'family',
      title: 'The Laus',
      dedication: '',
    })
  ).id!
  async function add(file: string, title: string) {
    return (
      await change(
        api,
        {
          type: 'add',
          details: { title, place: 'Toronto', taken: '1985', caption: '' },
        },
        space,
        file + '.webp',
      )
    ).id!
  }
  const tag = async (photo: string, name: string, x: number, y: number) =>
    (
      await change(
        api,
        { type: 'tag', photo, marker: null, name, point: { x, y } },
        space,
      )
    ).id!
  const shop = await add('shop', 'At the counter')
  const kitchen = await add('toronto', 'The kitchen')
  const mistaken = await tag(shop, 'Mei', 0.297, 0.417)
  const father = await tag(shop, 'Ming', 0.782, 0.364)
  const correct = await tag(kitchen, 'Mei', 0.68, 0.38)
  const sister = await tag(kitchen, 'Ah Ling', 0.32, 0.44)
  const album = await snapshot(api, space)
  const mei = album.people.find((p) => p.name === 'Mei')!.id
  const ling = album.people.find((p) => p.name === 'Ah Ling')!.id
  return {
    space,
    shop,
    kitchen,
    mistaken,
    father,
    correct,
    sister,
    mei,
    ling,
    album,
  }
}
const decide = (album: Album, decision: FaceDecision) => ({
  type: 'face',
  version: album.faceReview!.version,
  decision,
})
async function join(
  admin: Page,
  space: string,
  p: Page,
  authority: MemberRole,
) {
  const { token } = await change(
    admin.request,
    { type: 'invite', label: 'Yan', authority },
    space,
  )
  const res = await p.request.post('/api/session', {
    headers,
    data: { invite: token },
  })
  expect(res.status()).toBe(200)
}

test('keepers correct only one face, keep portraits separate, and undo on another device', async ({
  page,
  browser,
}) => {
  const { space, shop, kitchen, mistaken, father, correct, mei, ling, album } =
    await sample(page)
  const partner = await browser.newPage({ baseURL: origin })
  await join(page, space, partner, 'organizer')
  const api = page.request
  const load = () => snapshot(api, space)
  const portrait = (a: Album) => familyIndex(a).get(mei)?.portrait?.marker.id
  const tag = (a: Album, id: string) => a.markers.find((m) => m.id === id)!
  await change(
    api,
    {
      type: 'remove',
      photo: shop,
      marker: mistaken,
      revision: tag(album, mistaken).revision,
    },
    space,
    undefined,
    409,
  )
  await change(
    api,
    decide(album, { kind: 'portrait', marker: mistaken }),
    space,
  )
  const initial = await snapshot(partner.request)
  expect(portrait(initial)).toBe(mistaken)
  await change(
    api,
    decide(initial, { kind: 'portrait', marker: correct }),
    space,
  )
  const second = await load()
  expect(portrait(second)).toBe(correct)
  expect(tag(second, mistaken).person_id).toBe(mei)
  await change(
    partner.request,
    decide(second, { kind: 'undo', id: second.faceReview!.undo!.id }),
  )
  const back = await load()
  expect(portrait(back)).toBe(mistaken)
  await change(
    api,
    decide(initial, { kind: 'assign', marker: mistaken, person: ling }),
    space,
    undefined,
    409,
  )
  await change(
    api,
    decide(back, { kind: 'assign', marker: correct, person: ling }),
    space,
    undefined,
    409,
  )
  await change(
    api,
    decide(back, { kind: 'assign', marker: mistaken, person: ling }),
    space,
  )
  const moved = await load()
  expect(portrait(moved)).toBe(correct)
  expect(tag(moved, mistaken)).toMatchObject({
    person_id: ling,
    excluded: [mei],
    pinned: false,
  })
  expect(tag(moved, father)).toEqual(tag(back, father))
  expect(moved.relationships).toEqual(back.relationships)
  expect(moved.photos).toEqual(back.photos)
  await change(
    api,
    {
      type: 'tag',
      photo: shop,
      marker: mistaken,
      point: { x: 0.2, y: 0.2 },
      name: 'Mei',
      revision: tag(moved, mistaken).revision,
    },
    space,
    undefined,
    409,
  )
  await change(
    partner.request,
    decide(moved, { kind: 'undo', id: moved.faceReview!.undo!.id }),
  )
  const undo = await load()
  expect(portrait(undo)).toBe(mistaken)
  expect(tag(undo, mistaken)).toMatchObject({
    person_id: mei,
    excluded: [],
    pinned: true,
  })
  expect(undo.faceReview?.undo).toBeUndefined()
  await change(
    api,
    decide(undo, { kind: 'assign', marker: mistaken, person: null }),
    space,
  )
  const clear = await load()
  expect(tag(clear, mistaken)).toMatchObject({
    person_id: null,
    excluded: [mei],
  })
  await change(
    api,
    decide(clear, { kind: 'reject', marker: mistaken, person: mei }),
    space,
    undefined,
    409,
  )
  await change(
    api,
    decide(clear, { kind: 'reject', marker: mistaken, person: ling }),
    space,
  )
  const rejected = await load()
  expect(tag(rejected, mistaken).excluded).toEqual([ling, mei].sort())
  await change(
    api,
    decide(rejected, { kind: 'assign', marker: mistaken, person: ling }),
    space,
  )
  const revisited = await load()
  expect(tag(revisited, mistaken).excluded).toEqual([mei])
  await change(
    api,
    {
      type: 'story',
      photo: shop,
      marker: mistaken,
      question: null,
      narrator: 'Mei',
      body: 'Wai was here.',
    },
    space,
  )
  const withStory = await load()
  expect(withStory.faceReview?.undo).toBeUndefined()
  await change(
    api,
    decide(revisited, { kind: 'undo', id: revisited.faceReview!.undo!.id }),
    space,
    undefined,
    409,
  )
  await change(
    api,
    decide(withStory, { kind: 'assign', marker: mistaken, person: null }),
    space,
    undefined,
    409,
  )
  await change(
    api,
    {
      type: 'ask',
      photo: kitchen,
      marker: correct,
      prompt: 'Who is in the kitchen?',
    },
    space,
  )
  const linked = await load()
  await change(
    api,
    decide(linked, { kind: 'assign', marker: correct, person: null }),
    space,
    undefined,
    409,
  )
  expect((await load()).stories[0].body).toBe('Wai was here.')
  await partner.close()
})
test('only family keepers can see rejected pairs and change faces', async ({
  page,
  browser,
}) => {
  const { space, album, mistaken, mei } = await sample(page)
  const action = decide(album, {
    kind: 'assign',
    marker: mistaken,
    person: null,
  })
  await change(page.request, action, space)
  const current = await snapshot(page.request, space)
  const assign = decide(current, {
    kind: 'assign',
    marker: mistaken,
    person: mei,
  })
  for (const role of ['viewer', 'contributor'] as const) {
    const p = await browser.newPage({ baseURL: origin })
    await join(page, space, p, role)
    const limited = await snapshot(p.request)
    expect(limited.faceReview).toBeUndefined()
    expect(
      limited.markers.every((m) => !('excluded' in m) && !('revision' in m)),
    ).toBe(true)
    await change(p.request, assign, space, undefined, 403)
    await p.close()
  }
  for (const kind of ['family', 'workplace']) {
    const other = (
      await change(page.request, {
        type: 'newAlbum',
        kind,
        title: kind,
        dedication: '',
      })
    ).id!
    await change(
      page.request,
      assign,
      other,
      undefined,
      kind === 'family' ? 409 : 403,
    )
  }
  const partner = await browser.newPage({ baseURL: origin })
  await join(page, space, partner, 'organizer')
  const competing = decide(current, {
    kind: 'reject',
    marker: mistaken,
    person: album.people.find((p) => p.name === 'Ah Ling')!.id,
  })
  const http = await Promise.all(
    [page, partner].map((p, i) =>
      p.request.post('/api/album?space=' + space, {
        headers,
        multipart: { data: JSON.stringify(i === 0 ? assign : competing) },
      }),
    ),
  )
  expect(http.map((r) => r.status()).sort()).toEqual([201, 409])
  await partner.close()
})

test('a keeper previews a single face on a phone, cancels or saves, then can undo after reload', async ({
  page,
}) => {
  const { space, shop, mistaken, correct, mei, ling } = await sample(page)
  await page.setViewportSize({ width: 375, height: 667 })
  const go = async (name: string) => button(page, name).click()
  const album = () => snapshot(page.request, space)
  const current = async () =>
    (await album()).markers.find((t) => t.id === mistaken)!
  const url = '/album?space=' + space
  const dialog = page.getByRole('dialog')
  const fits = async () => {
    await expect(dialog).toBeVisible()
    expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(
      true,
    )
  }
  await page.goto(url + '#person/' + mei)
  await go('Review faces')
  await go('Review At the counter')
  await fits()
  await go('Use as portrait')
  await expect(dialog.getByText('2 photos · Same tags')).toBeVisible()
  await go('Save change')
  await expect(dialog.getByText('Portrait pinned.')).toBeVisible()
  expect((await current()).pinned).toBe(true)
  await go('Change this name')
  await go('Ah Ling')
  await expect(dialog.getByText('2 → 1 photo')).toBeVisible()
  await expect(dialog.getByText('1 → 2 photos')).toBeVisible()
  await fits()
  await go('Cancel')
  expect((await current()).person_id).toBe(mei)
  await go('Change this name')
  await go('Ah Ling')
  await go('Save change')
  await expect(dialog.getByText('Saved this face as Ah Ling.')).toBeVisible()
  expect(await current()).toMatchObject({
    person_id: ling,
    pinned: false,
    excluded: [mei],
  })
  expect(familyIndex(await album()).get(mei)?.portrait?.marker.id).toBe(correct)
  await page.reload()
  await page.goto(url + '#people')
  await go('Review last face change')
  await go('Undo')
  await expect(dialog.getByText('Change undone.')).toBeVisible()
  expect(await current()).toMatchObject({
    person_id: mei,
    pinned: true,
    excluded: [],
  })
  await go('Change this name')
  await go('Leave unnamed')
  await go('Save change')
  await expect(dialog.getByText('The face is now unnamed.')).toBeVisible()
  await go('Choose a name')
  await expect(dialog.getByText('Previously ruled out')).toBeVisible()
  await go('Cancel')
  await go('Undo')
  await expect(dialog.getByText('Change undone.')).toBeVisible()
  await go('Close')
  await change(
    page.request,
    {
      type: 'ask',
      photo: shop,
      marker: mistaken,
      prompt: 'Who owned this shop?',
    },
    space,
  )
  await page.goto(url + '#person/' + mei)
  await page.reload()
  await go('Review faces')
  await expect(dialog.getByText('Who owned this shop?')).toBeVisible()
  await expect(button(page, 'Change this name')).toHaveCount(0)
  await go('Review The kitchen')
  await go('Change this name')
  await expect(dialog.getByRole('button', { name: /Ah Ling/ })).toBeDisabled()
})
