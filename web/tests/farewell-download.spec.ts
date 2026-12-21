import { test, expect, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join as pathJoin } from 'node:path'
import { pathToFileURL } from 'node:url'
import { strFromU8, unzipSync } from 'fflate'
import { NextRequest } from 'next/server'
import { GET } from '../app/api/album/download/route'
import { objectKey } from '../lib/storage'
import type { MemberRole } from '../lib/model'
import {
  button,
  change,
  checkSizes,
  endpoint,
  headers,
  origin,
  owner,
  snapshot,
} from './private-fixture'

const url = (id: string) => '/api/album/download?space=' + id
const create = async (page: Page) => {
  await owner(page)
  return (
    await change(page.request, {
      type: 'newAlbum',
      kind: 'workplace',
      title: 'For Chris 陳先生',
      dedication: 'All those Friday lunches.\nWe’ll miss you.',
    })
  ).id!
}
async function join(
  root: Page,
  album: string,
  guest: Page,
  authority: MemberRole,
) {
  const { token, id } = await change(
    root.request,
    {
      type: 'invite',
      label: 'Private invitation label',
      authority,
    },
    album,
  )
  if (authority === 'contributor') {
    await guest.goto('/join#' + token)
    await expect(guest.getByRole('heading', { level: 1 })).toHaveText(
      'For Chris 陳先生',
    )
    await expect(guest.locator('body')).toContainText(
      'Organizers can download a copy',
    )
  }
  const res = await guest.request.post('/api/session', {
    headers,
    data: { invite: token },
  })
  expect(res.status()).toBe(200)
  return {
    id: id!,
    token: token!,
    code: (await res.json()).returnCode as string,
  }
}
const photo = (title: string, chapter_id: string | null = null) => ({
  type: 'add',
  details: {
    title,
    chapter_id,
    taken: '2013',
    place: 'Hong Kong',
    caption: 'The first day of the new team.',
  },
})
const message = (id: string, narrator: string, body: string) => ({
  type: 'story',
  photo: id,
  marker: null,
  question: null,
  narrator,
  body,
})

test('only the owner and current organizer can download one explicit workplace album', async ({
  page,
  browser,
  request,
}) => {
  const id = await create(page)
  const family = await snapshot(page.request)
  const other = await create(page)
  const link = url(id)
  expect((await request.get(link)).status()).toBe(401)
  expect((await page.request.get(url(family.id) + '&summary=1')).status()).toBe(
    200,
  )
  expect((await page.request.get('/api/album/download')).status()).toBe(403)
  for (const role of ['viewer', 'contributor', 'organizer'] as const) {
    const guest = await browser.newPage({ baseURL: origin })
    try {
      const member = await join(page, id, guest, role)
      await guest.goto('/album')
      await expect(guest.getByRole('heading', { level: 1 })).toHaveText(
        'For Chris 陳先生',
      )
      for (const suffix of ['', '&summary=1']) {
        expect((await guest.request.get(link + suffix)).status()).toBe(
          role === 'organizer' ? 200 : 403,
        )
        expect((await guest.request.get(url(other) + suffix)).status()).toBe(
          403,
        )
      }
      if (role !== 'organizer') {
        await expect(button(guest, 'Download album')).toHaveCount(0)
      } else {
        await change(page.request, { type: 'revoke', member: member.id }, id)
        expect((await guest.request.get(link)).status()).toBe(401)
      }
    } finally {
      await guest.close()
    }
  }
  const res = await page.request.get(link)
  expect(res.status()).toBe(200)
  expect(res.headers()['cache-control']).toContain('no-store')
  expect(res.headers()['content-type']).toContain('application/zip')
  const zip = unzipSync(await res.body())
  expect(strFromU8(zip['index.html'])).toContain('For Chris 陳先生')
  expect(strFromU8(zip['album.json'])).not.toContain(family.photos[0].title)
  const book = JSON.parse(strFromU8(zip['album.json']))
  expect(book.lifestory_album).toBe(1)
  expect(book.kind).toBe('workplace')
  expect(Date.parse(book.exported_at)).not.toBeNaN()
  expect(res.headers()['content-disposition']).toContain('LifeStory-Farewell-')
})

test('a family owner downloads the whole album; contributors and viewers cannot', async ({
  page,
  browser,
}) => {
  await owner(page)
  const api = page.request
  const title = 'Lee family 李家'
  const id = (
    await change(api, {
      type: 'newAlbum',
      kind: 'family',
      title,
      dedication: '',
    })
  ).id!
  const one = (await change(api, photo('Grandpa’s shop'), id, 'shop.webp')).id!
  await change(
    api,
    message(one, 'Ling', 'The clock ran seven minutes fast.'),
    id,
  )
  const res = await api.get(url(id))
  expect(res.status()).toBe(200)
  expect(res.headers()['content-disposition']).toContain('LifeStory-Album-')
  const zip = unzipSync(await res.body())
  const json = strFromU8(zip['album.json'])
  const book = JSON.parse(json)
  expect(book.lifestory_album).toBe(1)
  expect(book.kind).toBe('family')
  expect(Date.parse(book.exported_at)).not.toBeNaN()
  expect(book.sections.map((s: { title: string }) => s.title)).toEqual([
    'Photos',
  ])
  expect(json).not.toContain('"source"')
  expect(strFromU8(zip['index.html'])).toContain(title)
  expect(strFromU8(zip['index.html'])).toContain(
    await readFile('vendor/lifestory-album/LICENSE', 'utf8'),
  )
  await page.goto('/album?space=' + id + '#roles')
  await button(page, 'Download album').click()
  await expect(page.getByRole('dialog')).toContainText('1 photo')
  for (const authority of ['contributor', 'viewer'] as const) {
    const guest = await browser.newPage({ baseURL: origin })
    try {
      const { token } = await change(
        api,
        { type: 'invite', label: 'Cousin', authority },
        id,
      )
      const session = await guest.request.post('/api/session', {
        headers,
        data: { invite: token },
      })
      expect(session.status()).toBe(200)
      for (const suffix of ['', '&summary=1'])
        expect((await guest.request.get(url(id) + suffix)).status()).toBe(403)
      await guest.goto('/album#roles')
      await expect(guest.getByRole('heading', { level: 1 })).toHaveText(title)
      await expect(button(guest, 'Download album')).toHaveCount(0)
    } finally {
      await guest.close()
    }
  }
})

test('a damaged original, a change or loss of access interrupts a ZIP before the index', async ({
  page,
  browser,
}) => {
  const id = await create(page)
  const api = page.request
  const lead = await browser.newPage({ baseURL: origin })
  try {
    const member = await join(page, id, lead, 'organizer')
    const first = (await change(api, photo('First'), id, 'tea.webp')).id!
    await change(api, photo('Second'), id, 'shop.webp')
    // Drive the same route one chunk at a time so changes land between files.
    const cookie = (await lead.context().cookies(origin))
      .map((c) => c.name + '=' + c.value)
      .join('; ')
    const start = async () => {
      const res = await GET(
        new NextRequest(new URL(url(id), origin), {
          headers: { host: new URL(origin).host, cookie },
        }),
      )
      expect(res.status).toBe(200)
      const reader = res.body!.getReader()
      expect((await reader.read()).done).toBe(false)
      return reader
    }
    const finish = async (reader: ReadableStreamDefaultReader<Uint8Array>) => {
      while (true) {
        const next = await reader.read()
        if (next.done) return
        expect(Buffer.from(next.value).includes('index.html')).toBe(false)
      }
    }
    const broken = await start()
    const file = pathJoin(
      process.env.LIFESTORY_TEST_MEDIA!,
      objectKey(id, first, 'original'),
    )
    await writeFile(file, Buffer.from('incomplete'))
    await expect(finish(broken)).rejects.toThrow('Export failed')
    await writeFile(file, await readFile('public/ah-ling/tea.webp'))
    const cancelled = await start()
    await cancelled.cancel()
    expect((await cancelled.read()).done).toBe(true)
    const changed = await start()
    await change(api, message(first, 'Sam', 'One more thing.'), id)
    await expect(finish(changed)).rejects.toThrow('Export failed')
    const revoked = await start()
    await change(api, { type: 'revoke', member: member.id }, id)
    await expect(finish(revoked)).rejects.toThrow('Export failed')
  } finally {
    await lead.close()
  }
})

test('an organizer downloads all years and opens the keepsake offline with every original, message and recording', async ({
  page,
  browser,
  request,
}, info) => {
  test.setTimeout(90000)
  const id = await create(page)
  const api = page.request
  const lead = await browser.newPage({
    baseURL: origin,
    viewport: { width: 390, height: 844 },
  })
  try {
    const membership = await join(page, id, lead, 'organizer')
    const chapter = async (title: string, period: string, summary: string) =>
      (
        await change(
          api,
          { type: 'chapter', chapter: null, title, period, summary },
          id,
        )
      ).id!
    const later = await chapter(
      'Regional team',
      '2019–2026',
      'Across three cities.',
    )
    const earlier = await chapter('First project', '2012–2016', 'Where we met.')
    const one = (
      await change(api, photo('Friday at the shop', earlier), id, 'shop.webp')
    ).id!
    await change(api, photo('Tea at four', later), id, 'tea.webp')
    await change(
      api,
      {
        type: 'tag',
        photo: one,
        marker: null,
        point: { x: 0.3, y: 0.4 },
        name: 'Janice 陳',
      },
      id,
    )
    const text = 'Thank you <Chris> & team.\n多謝你！'
    await change(api, message(one, 'Avery', text), id)
    const question = (
      await change(
        api,
        {
          type: 'ask',
          photo: one,
          marker: null,
          prompt: 'What did you learn?',
        },
        id,
      )
    ).id!
    await change(
      api,
      { type: 'ask', photo: one, marker: null, prompt: 'What did you learn?' },
      id,
    )
    const invite = await change(
      api,
      { type: 'link', question, share: true },
      id,
    )
    const response = await request.post('/api/answer', {
      headers: { ...headers, authorization: 'Bearer ' + invite.token },
      multipart: {
        data: JSON.stringify({ narrator: 'Ling', body: 'Listen first.' }),
        file: {
          name: 'reply.mp3',
          mimeType: 'audio/mpeg',
          buffer: await readFile('public/ah-ling/ling.mp3'),
        },
      },
    })
    expect(response.status()).toBe(201)
    const removed = (
      await change(api, photo('Deleted photo'), id, 'return.webp')
    ).id!
    await change(
      api,
      message(removed, 'Sam', 'Still here after the print was removed.'),
      id,
      'clock.mp3',
    )
    await change(api, { type: 'delete', item: 'photo', id: removed }, id)
    await change(
      api,
      { type: 'clip', title: 'A team toast', chapter_id: later, people: [] },
      id,
      'lau.mp3',
    )
    // The example film compresses well. A standard MP4 free-space box
    // tests a multi-megabyte transfer without distributing filler bytes.
    const free = Buffer.alloc(5 * 1024 * 1024)
    free.writeUInt32BE(free.length, 0)
    free.write('free', 4, 'ascii')
    const film = Buffer.concat([
      await readFile('public/ah-ling/LifeStory.mp4'),
      free,
    ])
    const posted = await api.post(endpoint(id), {
      headers,
      multipart: {
        data: JSON.stringify({
          type: 'clip',
          title: 'Our last Friday',
          people: [],
        }),
        file: { name: 'LifeStory.mp4', mimeType: 'video/mp4', buffer: film },
      },
    })
    expect(posted.status()).toBe(201)
    await lead.goto('/album#roles/' + earlier)
    await expect(
      lead.getByRole('heading', { name: 'Friday at the shop' }),
    ).toBeVisible()
    await expect(
      lead.getByRole('heading', { name: 'Tea at four' }),
    ).toHaveCount(0)
    await lead.screenshot({ path: info.outputPath('organizer-390.jpg') })
    await button(lead, 'Download album').click({ timeout: 5000 })
    const dialog = lead.getByRole('dialog')
    await expect(dialog).toContainText('2 photos')
    await expect(dialog).toContainText('3 messages')
    await expect(dialog).toContainText('3 recordings')
    await expect(dialog).toContainText('1 video')
    await expect(dialog).toContainText('index.html')
    const start = dialog.getByRole('link', { name: /Download ZIP/ })
    await expect(start).toHaveAttribute('href', url(id))
    await checkSizes(lead, info, 'download-')
    const ready = lead.waitForEvent('download')
    await start.click()
    const download = await ready
    expect(download.suggestedFilename()).toMatch(/\.zip$/i)
    await download.saveAs(info.outputPath('farewell.zip'))
    const bytes = await readFile(info.outputPath('farewell.zip'))
    expect(bytes.length).toBeGreaterThan(5 * 1024 * 1024)
    const files = unzipSync(bytes)
    const metadata = strFromU8(files['album.json'])
    const notes = strFromU8(files['messages.txt'])
    const html = strFromU8(files['index.html'])
    for (const secret of [
      membership.token,
      membership.id,
      membership.code,
      invite.token!,
      'Private invitation label',
      'Deleted photo',
      '/api/',
      'X-Amz-',
      process.env.LIFESTORY_ORIGIN!,
      '"spaces":',
      '"members":',
      '"access":',
      '"mine":',
      '"expires_at":',
    ]) {
      expect(metadata + notes + html).not.toContain(secret)
    }
    for (const part of [
      'Avery',
      text,
      'Sam',
      'Still here after the print was removed.',
      'Ling',
      'Listen first.',
      'What did you learn?',
      'Our last Friday',
      'A team toast',
      'Tea at four',
      'All those Friday lunches.',
    ]) {
      expect(notes).toContain(part)
    }
    expect(notes.match(/What did you learn\?/g)).toHaveLength(2)
    const all = Object.keys(files)
    const checksums = all
      .filter((file) => file !== 'checksums.txt')
      .map(
        (file) =>
          createHash('sha256').update(files[file]).digest('hex') + '  ' + file,
      )
    expect(files['checksums.txt']).toBeTruthy()
    expect(strFromU8(files['checksums.txt']).trim().split('\n').sort()).toEqual(
      checksums.sort(),
    )
    const media = all.filter((k) => /\.(mp3|mp4|webp)$/.test(k))
    expect(media).toHaveLength(6)
    const hashes = media.map((path) => {
      const hash = createHash('sha256').update(files[path]).digest('hex')
      expect(metadata).toContain(hash)
      expect(metadata).toContain(path)
      expect(html).toContain(path)
      return hash
    })
    for (const file of [
      'shop.webp',
      'tea.webp',
      'ling.mp3',
      'clock.mp3',
      'lau.mp3',
      'LifeStory.mp4',
    ]) {
      expect(hashes).toContain(
        createHash('sha256')
          .update(
            file === 'LifeStory.mp4'
              ? film
              : await readFile('public/ah-ling/' + file),
          )
          .digest('hex'),
      )
    }
    for (const [file, bytes] of Object.entries(files)) {
      expect(file).toMatch(/^(?:[a-z]+\/)?[a-z0-9-]+\.[a-z0-9]+$/)
      const path = info.outputPath('offline', file)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, bytes)
    }
    const offline = await browser.newPage()
    try {
      const remote: string[] = []
      offline.on('request', (r) => {
        if (/^https?:/.test(r.url())) remote.push(r.url())
      })
      await offline.context().setOffline(true)
      await offline.goto(
        pathToFileURL(info.outputPath('offline', 'index.html')).href,
      )
      await expect(offline.getByRole('heading', { level: 1 })).toHaveText(
        'For Chris 陳先生',
      )
      await expect(offline.locator('body')).toContainText(text)
      await expect(offline.locator('body')).toContainText('Janice 陳')
      await expect(offline.locator('body')).toContainText(
        'Still here after the print was removed.',
      )
      const copy = await offline.locator('body').innerText()
      expect(copy.indexOf('Where we met.')).toBeLessThan(
        copy.indexOf('Across three cities.'),
      )
      await expect(offline.locator('img')).toHaveCount(2)
      await expect(offline.locator('audio')).toHaveCount(3)
      await expect(offline.locator('video')).toHaveCount(1)
      await offline.evaluate(() =>
        Promise.all(
          Array.from(document.images, (el) => {
            el.loading = 'eager'
            return el.decode()
          }),
        ),
      )
      await offline.evaluate(() =>
        Promise.all(
          Array.from(
            document.querySelectorAll('audio'),
            (el) =>
              new Promise<void>((resolve, reject) => {
                el.onloadedmetadata = () =>
                  Number.isFinite(el.duration)
                    ? resolve()
                    : reject(new Error('No duration'))
                el.onerror = () =>
                  reject(new Error('Cannot open exported recording'))
                el.load()
              }),
          ),
        ),
      )
      await offline.evaluate(async () => {
        for (const player of document.querySelectorAll<HTMLMediaElement>(
          'audio, video',
        )) {
          if (
            player.tagName === 'VIDEO' &&
            !player.canPlayType('video/mp4; codecs="avc1.42E01E"')
          )
            continue
          player.muted = true
          await player.play()
          player.pause()
        }
      })
      await checkSizes(offline, info, 'offline-')
      expect(remote).toEqual([])
    } finally {
      await offline.close()
    }
  } finally {
    await lead.close()
  }
})
