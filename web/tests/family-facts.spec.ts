import { test, expect, type Browser, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import {
  button,
  change,
  headers,
  origin,
  owner,
  snapshot,
} from './private-fixture'
import { type Revision, type Correction } from '../lib/shared-facts'

const details = {
  title: 'Lunch at the flat',
  place: '',
  taken: '1984',
  caption: 'My words',
  format: 'scan',
  digitized: '2023',
}
async function setup(page: Page, kind = 'family') {
  const space = (
    await change(page.request, {
      type: 'newAlbum',
      kind,
      title: 'The family print',
      dedication: '',
    })
  ).id!
  const photo = (
    await change(page.request, { type: 'add', details }, space, 'toronto.webp')
  ).id!
  return { space, photo }
}
async function join(
  browser: Browser,
  page: Page,
  space: string,
  label: string,
  authority = 'contributor',
) {
  const member = await browser.newPage({
    baseURL: origin,
    viewport: { width: 390, height: 800 },
    hasTouch: true,
  })
  const { id, token } = await change(
    page.request,
    { type: 'invite', authority, label },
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
  return { member, id }
}
const historyURL = (id: string) => '/api/album/history?photo=' + id
async function log(page: Page, id: string): Promise<Revision[]> {
  const res = await page.request.get(historyURL(id))
  expect(res.status()).toBe(200)
  expect(res.headers()['cache-control']).toContain('no-store')
  return (await res.json()).revisions
}
const edit = (
  field: Correction['field'],
  value: string,
  base = 0,
  kind: Correction['kind'] = 'change',
) => ({ field, value, base, kind })
const facts = (photo: string, ...edits: Correction[]) => ({
  type: 'facts',
  photo,
  edits,
})
const here = async (p: Page) => (await snapshot(p.request)).photos[0]

test('three relatives with no tree links can compare dates, keep uncertainty and undo only the place', async ({
  page,
  browser,
}, info) => {
  await owner(page)
  const { space, photo } = await setup(page)
  const { member: yan } = await join(browser, page, space, 'Yan')
  const { member: wai } = await join(browser, page, space, 'Uncle Wai')
  const { member: ling } = await join(browser, page, space, 'Ah Ling')
  try {
    for (const p of [yan, wai]) {
      await p.goto('/album#roles')
      await button(p, 'Edit details').tap()
      await expect(p.getByLabel('When', { exact: true })).toHaveValue('1984')
      await expect(p.getByLabel('Caption')).toHaveCount(0)
    }
    await yan.getByLabel('When', { exact: true }).fill('1985')
    await button(yan, 'Save changes').tap()
    await expect(yan.getByRole('dialog')).toHaveCount(0)
    await wai.getByLabel('Where', { exact: true }).fill('Toronto')
    await wai.getByLabel('When', { exact: true }).fill('1986')
    await button(wai, 'Save changes').tap()
    await expect(wai.getByRole('radio', { name: '1985 Yan' })).toBeVisible()
    await expect(
      wai.getByRole('radio', { name: '1986 Uncle Wai' }),
    ).toBeVisible()
    await button(wai, 'Leave it open').tap()
    expect(await here(ling)).toMatchObject({
      taken: '1985',
      place: 'Toronto',
      caption: 'My words',
      digitized: '2023',
      heads: {
        taken: { version: 2, open: true },
        place: { version: 1, open: false },
      },
    })
    expect((await snapshot(ling.request)).people).toEqual([])
    await ling.goto('/album#roles')
    await button(ling, 'Compare dates').tap()
    const both = ling.getByRole('radio', { name: /1985 or 1986/ })
    await expect(
      ling.getByRole('dialog').getByRole('heading', { name: 'Photo details' }),
    ).toBeInViewport()
    await both.check()
    await expect(button(ling, 'Use this date')).toBeEnabled()
    await ling.screenshot({
      path: info.outputPath('opened.png'),
      animations: 'disabled',
    })
    for (const width of [320, 390, 768, 1100]) {
      await ling.setViewportSize({ width, height: 780 })
      const dialog = ling.getByRole('dialog')
      expect(
        await dialog.evaluate((d) =>
          [
            d,
            ...d.querySelectorAll('.dialog-body,.facts,.facts-options'),
          ].every((n) => n.scrollWidth <= n.clientWidth + 1),
        ),
      ).toBeTruthy()
      if (width === 390)
        await ling.screenshot({
          path: info.outputPath('compare.png'),
          animations: 'disabled',
        })
    }
    await button(ling, 'Use this date').tap()
    await expect(ling.getByRole('dialog')).toHaveCount(0)
    expect(await here(wai)).toMatchObject({
      taken: '1985 or 1986',
      place: 'Toronto',
    })
    await button(ling, 'Changes').tap()
    await button(ling, 'Undo place').tap()
    await expect(ling.getByRole('dialog')).toHaveCount(0)
    expect(await here(yan)).toMatchObject({
      taken: '1985 or 1986',
      place: '',
      digitized: '2023',
      caption: 'My words',
    })
    const history = await log(yan, photo)
    expect(history.map((r) => [r.author, r.kind, r.value])).toEqual([
      ['Ah Ling', 'undo', ''],
      ['Ah Ling', 'merge', '1985 or 1986'],
      ['Uncle Wai', 'change', 'Toronto'],
      ['Uncle Wai', 'alternative', '1986'],
      ['Yan', 'change', '1985'],
    ])
    expect(Object.keys(history[0]).sort()).toEqual([
      'author',
      'based_on',
      'before',
      'created_at',
      'field',
      'kind',
      'value',
      'version',
    ])
    await button(ling, 'Changes').tap()
    await button(ling, 'I remember it differently').last().tap()
    await ling.getByLabel('Your date').fill('1987')
    await button(ling, 'Keep both accounts').tap()
    await expect(
      ling.getByRole('radio', { name: '1987 Ah Ling' }),
    ).toBeVisible()
  } finally {
    await Promise.all([yan.close(), wai.close(), ling.close()])
  }
})

test('simultaneous saves preserve independent changes and competing dates, including a stale comparison', async ({
  page,
  browser,
}) => {
  await owner(page)
  const { space, photo } = await setup(page)
  const { member: a } = await join(browser, page, space, 'Yan')
  const { member: b } = await join(browser, page, space, 'Wai')
  try {
    await page.goto('/album?space=' + space + '#photo/' + photo)
    await button(page, 'Edit photo details').click()
    const first = facts(photo, edit('place', 'Toronto'), edit('taken', '1985'))
    const second = facts(
      photo,
      edit('title', 'Birthday lunch'),
      edit('taken', '1986'),
    )
    const results = await Promise.all([
      change(a.request, first),
      change(b.request, second),
    ])
    expect(results.map((r) => r.conflict).sort()).toEqual([false, true])
    expect(await here(a)).toMatchObject({
      place: 'Toronto',
      title: 'Birthday lunch',
      heads: { taken: { version: 2, open: true } },
    })
    await Promise.all([change(a.request, first), change(b.request, second)])
    expect(await log(a, photo)).toHaveLength(4)
    // The older full editor must not replay its old shared fields.
    await page.getByLabel('Caption').fill('A note on the back')
    await button(page, 'Save changes').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await here(a)).toMatchObject({
      caption: 'A note on the back',
      title: 'Birthday lunch',
      place: 'Toronto',
    })
    await a.goto('/album#roles')
    await button(a, 'Compare dates').click()
    await a.getByRole('radio', { name: 'Write another date' }).check()
    await a.getByLabel('New date').fill('Mid 1980s')
    await change(b.request, facts(photo, edit('taken', '1987', 2)))
    await button(a, 'Use this date').click()
    await expect(a.getByRole('radio', { name: '1987 Wai' })).toBeVisible()
    await expect(a.getByLabel('New date')).toHaveValue('Mid 1980s')
    expect((await here(a)).heads?.taken).toMatchObject({
      open: true,
      version: 3,
    })
    await button(a, 'Use this date').click()
    await expect(a.getByRole('dialog')).toHaveCount(0)
    expect((await here(b)).taken).toBe('Mid 1980s')
    await change(
      b.request,
      facts(
        photo,
        edit('title', 'Not saved', 1),
        edit('taken', '1987', 3, 'merge'),
      ),
      undefined,
      undefined,
      409,
    )
    expect((await here(a)).title).toBe('Birthday lunch')
    const archive = await page.request.get(
      '/api/export/' + photo + '?space=' + space,
    )
    expect(archive.status()).toBe(200)
    const meta = strFromU8(unzipSync(await archive.body())['metadata.json'])
    expect(meta).toContain('Mid 1980s')
    expect(meta).not.toMatch(/heads|1987|1985|1986|based_on|"author"/)
    await button(a, 'Changes').click()
    await a.getByText('Earlier dates', { exact: true }).click()
    await button(a, 'Use “1984”').click()
    await expect(a.getByRole('dialog')).toHaveCount(0)
    expect(await here(b)).toMatchObject({
      taken: '1984',
      place: 'Toronto',
      title: 'Birthday lunch',
      caption: 'A note on the back',
    })
  } finally {
    await Promise.all([a.close(), b.close()])
  }
})

test('a contributor can edit only shared facts, a viewer can read them, and revocation takes effect on save', async ({
  page,
  browser,
}) => {
  await owner(page)
  const { space, photo } = await setup(page)
  const other = await setup(page)
  const work = await setup(page, 'workplace')
  const { member: a, id } = await join(browser, page, space, 'Yan')
  const { member: v } = await join(browser, page, space, 'Visitor', 'viewer')
  const update = facts(photo, edit('place', 'Toronto'))
  try {
    await change(a.request, update)
    await change(
      a.request,
      { ...update, author: 'Someone else' },
      undefined,
      undefined,
      400,
    )
    await change(
      a.request,
      {
        ...update,
        copy: {
          before: { format: 'scan', digitized: '2023', caption: 'My words' },
          after: { format: 'original', digitized: '', caption: 'Someone else' },
        },
      },
      undefined,
      undefined,
      403,
    )
    await change(
      a.request,
      { type: 'edit', photo, details },
      undefined,
      undefined,
      403,
    )
    await change(
      page.request,
      { type: 'edit', photo, details },
      space,
      undefined,
      409,
    )
    await change(
      a.request,
      facts(other.photo, edit('place', 'HK')),
      undefined,
      undefined,
      404,
    )
    await change(a.request, update, other.space, undefined, 403)
    await change(
      page.request,
      facts(work.photo, edit('taken', '1990')),
      work.space,
      undefined,
      403,
    )
    await change(v.request, update, undefined, undefined, 403)
    expect((await a.request.get(historyURL(other.photo))).status()).toBe(404)
    expect(
      (
        await page.request.get(historyURL(work.photo) + '&space=' + work.space)
      ).status(),
    ).toBe(403)
    await v.goto('/album#roles')
    await button(v, 'Changes').click()
    await expect(v.getByRole('dialog')).toContainText('Toronto')
    await expect(button(v, 'Undo place')).toHaveCount(0)
    await expect(button(v, 'Edit details')).toHaveCount(0)
    await change(page.request, { type: 'revoke', member: id }, space)
    await change(
      a.request,
      facts(photo, edit('place', 'Vancouver', 1)),
      undefined,
      undefined,
      401,
    )
    expect((await a.request.get(historyURL(photo))).status()).toBe(401)
    expect(await log(v, photo)).toMatchObject([
      { author: 'Yan', value: 'Toronto' },
    ])
  } finally {
    await Promise.all([a.close(), v.close()])
  }
})
