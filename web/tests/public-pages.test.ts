import { test } from 'node:test'
import assert from 'node:assert/strict'
import config from '../next.config'
import { publicPages, site } from '../lib/site'
import sitemap from '../app/sitemap'
import robots from '../app/robots'
import { isLocalAddress, shareStory } from '../public/preview/share.js'
import { mailReady, waitlistEnabled } from '../lib/mail'
import { signup } from '../lib/waitlist'
import { album } from '../public/preview/memories.js'
import { pages } from '../lib/ah-ling'

test('every example has matching English and Traditional Chinese descriptions', () => {
  assert.equal(album.length, pages.length)
  for (const picture of album) {
    assert.equal(picture.alt, pages.find((p) => p.id === picture.id)?.alt)
    assert.match(picture.altZh, /[\p{Script=Han}]/u)
    assert.notEqual(picture.altZh, picture.title[1])
  }
})

test('local addresses stay local while HTTPS film links still use the share sheet', async (t) => {
  for (const name of ['localhost', '127.0.0.1', '[::1]'])
    assert.equal(isLocalAddress('http://' + name + ':3187/album'), true)
  const link = 'https://album.example.invalid/#film'
  assert.equal(isLocalAddress(link), false)
  const native = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const sent: string[] = []
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { share: async ({ url }: { url: string }) => sent.push(url) },
  })
  t.after(() => {
    if (native) Object.defineProperty(globalThis, 'navigator', native)
    else Reflect.deleteProperty(globalThis, 'navigator')
  })
  assert.equal(await shareStory(link, 'Watch together'), 'sent')
  assert.deepEqual(sent, [link])
})

test('demo mail alone never enables signup', async (t) => {
  const changes = {
    LIFESTORY_ORIGIN: 'https://album.example.invalid',
    LIFESTORY_MAIL_FROM: 'demo@example.invalid',
    RESEND_API_KEY: 'example-only',
    LIFESTORY_WAITLIST: '',
  }
  for (const [name, value] of Object.entries(changes)) {
    const old = process.env[name]
    t.after(() => {
      if (old === undefined) delete process.env[name]
      else process.env[name] = old
    })
    process.env[name] = value
  }
  assert.ok(mailReady())
  assert.equal(waitlistEnabled(), false)
  await assert.rejects(
    signup({ email: 'reader@example.invalid', website: '' }, 'test'),
    { status: 503 },
  )
  await assert.rejects(
    signup({ action: 'confirm', token: 'a'.repeat(43) }, 'test'),
    { status: 503 },
  )
  process.env.LIFESTORY_WAITLIST = '1'
  assert.ok(waitlistEnabled())
})

test('public links and redirects stay on the host running this copy', async () => {
  const routes = await config.redirects!()
  assert.equal(routes.length, 1)
  assert.equal(routes[0].source, '/preview/blue.html')
  assert.equal(routes[0].destination, '/preview/keeper.html')
  assert.deepEqual(
    sitemap().map((s) => s.url),
    publicPages.map((path) => site + path),
  )
  assert.deepEqual(robots().rules, { userAgent: '*', disallow: '/' })
})
