// Exercise the operator instructions against a fresh instance. No outside
// services, credentials, existing data directory or test database are used.
import { strict as assert } from 'node:assert'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import {
  cpSync,
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { strFromU8, unzipSync } from 'fflate'
import { verifyFolder } from '../vendor/lifestory-album/src/folder.js'
const web = fileURLToPath(new URL('../', import.meta.url))
const root = join(web, '..')
// A backup must retain private permissions, including new directories.
process.umask(0o077)
const scratch = mkdtempSync(join(tmpdir(), 'ls-host-'))
const env = Object.fromEntries(
  ['PATH', 'HOME', 'USER', 'TMPDIR', 'LANG', 'TZ']
    .filter((k) => process.env[k])
    .map((k) => [k, process.env[k]]),
)
let server
let origin
let cookie
async function choosePort() {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  env.LIFESTORY_PORT = String(probe.address().port)
  origin = 'http://127.0.0.1:' + env.LIFESTORY_PORT
  await new Promise((resolve) => probe.close(resolve))
}
function cli(command, args = [], fail = false, cwd = root) {
  const result = spawnSync(process.execPath, ['manage.mjs', command, ...args], {
    cwd,
    env,
    encoding: 'utf8',
    timeout: 90000,
  })
  if (result.error || (fail ? result.status !== 1 : result.status !== 0)) {
    throw Error(
      command +
        ' returned ' +
        result.status +
        '\n' +
        (result.error?.message || result.stderr),
    )
  }
  return fail ? result.stderr : result.stdout
}
function init(name, example = false) {
  const home = join(scratch, name)
  env.LIFESTORY_HOME = home
  const log = cli('init', example ? ['--example'] : [])
  assert.ok((log.match(/Applied /g) || []).length >= 13)
  assert.equal(statSync(home).mode & 0o777, 0o700)
  assert.equal(statSync(join(home, 'config.json')).mode & 0o777, 0o600)
  assert.ok(!readdirSync(home).some((f) => f.startsWith('.initdb-')))
  cli('init', [], true)
  assert.ok(!cli('migrate').includes('Applied '))
  console.log(
    'Initialized ' +
      name +
      ', checked file permissions, repeat init refusal and migration replay.',
  )
}
async function start() {
  cookie = ''
  server = spawn(process.execPath, ['manage.mjs', 'start'], {
    cwd: root,
    env,
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  for (let i = 0; i < 180; i++) {
    if (server.exitCode !== null || server.signalCode)
      throw Error('Launcher stopped')
    const page = await fetch(origin + '/album', {
      signal: AbortSignal.timeout(2000),
    }).catch(() => null)
    if (page?.ok && (await page.text()).includes('Sign-in code')) return
    await wait(125)
  }
  throw Error('Site did not start on loopback.')
}
async function previousVersion() {
  // Initialize an earlier schema in a disposable folder without touching
  // the current checkout or an existing installation.
  const older = join(scratch, 'older')
  const migrations = 'supabase/migrations'
  mkdirSync(join(older, migrations), { recursive: true })
  mkdirSync(join(older, 'web'))
  for (const path of ['web/package.json', 'manage.mjs'])
    cpSync(join(root, path), join(older, path))
  symlinkSync(join(web, 'node_modules'), join(older, 'web/node_modules'), 'dir')
  const names = readdirSync(join(root, migrations))
    .filter((n) => n.endsWith('.sql'))
    .sort()
  const pending = names.pop()
  for (const name of names)
    cpSync(join(root, migrations, name), join(older, migrations, name))
  env.LIFESTORY_HOME = join(scratch, 'upgrade')
  cli('init', [], false, older)
  assert.match(cli('start', [], true), /node manage.mjs migrate/)
  assert.ok(!existsSync(join(env.LIFESTORY_HOME, 'postgres/postmaster.pid')))
  assert.ok(cli('migrate').includes('Applied ' + pending))
  await start()
  await login()
  assert.equal((await (await call('/api/album')).json()).kind, 'family')
  await stop()
  console.log(
    'Startup refused a pending migration. Explicit upgrade and sign-in passed.',
  )
}
function staleDatabase() {
  const pg = join(env.LIFESTORY_HOME, 'postgres')
  // This path is only used after a verified clean stop in this test.
  writeFileSync(join(pg, 'postmaster.pid'), '99999999\n' + pg + '\n', {
    flag: 'wx',
  })
  cli('migrate')
  assert.ok(!existsSync(join(pg, 'postmaster.pid')))
  const status = spawnSync(
    'pg_ctl',
    ['-w', '-D', pg, '-l', join(scratch, 'test.log'), 'start'],
    { env, encoding: 'utf8' },
  )
  assert.equal(status.status, 0, status.stderr)
  try {
    assert.match(cli('migrate', [], true), /already running/)
    cli('stop-db')
    assert.match(cli('stop-db'), /already stopped/)
  } finally {
    if (existsSync(join(pg, 'postmaster.pid')))
      spawnSync('pg_ctl', ['-w', '-D', pg, '-m', 'fast', 'stop'], { env })
  }
  writeFileSync(join(pg, 'postmaster.pid'), '99999999\n' + pg + '\n', {
    flag: 'wx',
  })
  console.log(
    'Stale process file, duplicate guard and leftover database stop passed.',
  )
}
async function demoMailOnly() {
  const conf = join(env.LIFESTORY_HOME, 'config.json')
  const settings = JSON.parse(readFileSync(conf, 'utf8'))
  assert.equal(settings.waitlist, false)
  writeFileSync(
    conf,
    JSON.stringify({
      ...settings,
      mail: 'resend',
      sender: 'host@example.invalid',
      origin: 'https://album.example.invalid',
      contact: 'Contact the example operator.',
    }),
  )
  env.RESEND_API_KEY = 'test-placeholder'
  try {
    await start()
    for (const page of ['/', '/about', '/access', '/privacy']) {
      const html = await (await call(page)).text()
      assert.doesNotMatch(
        html,
        /Join the waitlist|when LifeStory opens|Also let me know|Demo and waitlist|name="launch"/i,
      )
      if (page === '/privacy')
        assert.match(html, /Contact the example operator/)
    }
    assert.match(await (await call('/')).text(), /Open your album/)
    // The form checks the URL fragment after hydration. This link is the
    // server-rendered part of the page that depends on mail availability.
    assert.match(
      await (await call('/access')).text(),
      /Hear Ah Ling’s voice notes without email/,
    )
  } finally {
    await stop()
    delete env.RESEND_API_KEY
    writeFileSync(conf, JSON.stringify(settings))
  }
  console.log('Demo email alone leaves the host waitlist off. No emails sent.')
}
async function stop() {
  if (server && server.exitCode === null && !server.signalCode) {
    const done = once(server, 'exit')
    server.kill('SIGTERM')
    const [code] = await done
    assert.equal(code, 0)
  }
  server = undefined
  assert.ok(!existsSync(join(env.LIFESTORY_HOME, 'postgres/postmaster.pid')))
}
async function call(path, status = 200, options = {}) {
  const { privateRequest = true, data, headers = {} } = options
  const response = await fetch(origin + path, {
    headers: {
      ...(privateRequest && cookie ? { cookie } : {}),
      ...(data ? { origin, 'content-type': 'application/json' } : {}),
      ...headers,
    },
    method: data ? 'POST' : 'GET',
    redirect: 'manual',
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(15000),
  })
  assert.equal(response.status, status, path)
  return response
}
async function login() {
  const code = cli('code').trim().split('\n').at(-1)
  const response = await call('/api/session', 200, { data: { code } })
  cookie = response.headers.get('set-cookie').split(';')[0]
  assert.ok(cookie.startsWith('ls_local_owner='))
}
async function publicAccess() {
  const site = await (await call('/')).text()
  assert.ok(site.includes('Open your album'))
  assert.ok(site.includes('id="join"'))
  assert.ok(site.includes('Download LifeStory'))
  assert.ok(site.includes(origin + '/ah-ling/shop.webp'))
  assert.ok(!site.includes('type="email"'))
  assert.ok(site.includes('/lifestory-source.zip'))
  assert.ok((await (await call('/about')).text()).includes(origin + '/about'))
  assert.ok(
    (await (await call('/sitemap.xml')).text()).includes(origin + '/privacy'),
  )
  assert.ok((await (await call('/notices.txt')).text()).includes('Mediabunny'))
  assert.ok(
    Buffer.from(
      await (await call('/lifestory-source.zip')).arrayBuffer(),
    ).equals(readFileSync(join(web, 'public/lifestory-source.zip'))),
  )
  await call('/api/album', 401)
  await call('/api/waitlist', 503, {
    data: { email: 'reader@example.invalid' },
  })
  await call('/api/demo-access', 503, {
    data: { action: 'request', email: 'reader@example.invalid' },
  })
  const link = cli('demo').trim().split('\n').at(-1)
  assert.ok(link.startsWith(origin + '/access#open/'))
  const data = { action: 'open', token: new URL(link).hash.slice(6) }
  const opened = await call('/api/demo-access', 200, { data })
  const demo = opened.headers.get('set-cookie').split(';')[0]
  const headers = { cookie: demo }
  for (const path of ['/demo', '/preview/keeper.html', '/preview/faces.html']) {
    assert.ok(
      (await (await call(path, 200, { headers })).text()).includes(
        'demo-navigation',
      ),
    )
  }
  await call('/api/album', 401, { headers })
  await call('/api/demo-access', 410, { data })
  console.log(
    'Host URLs, disabled email, matching source, one-time demo access and private album separation passed.',
  )
}
async function archive(album) {
  const route = '/api/album/download?space=' + album.id
  await call(route, 401, { privateRequest: false })
  const archive = unzipSync(
    new Uint8Array(await (await call(route)).arrayBuffer()),
  )
  const output = join(scratch, album.kind)
  for (const [name, contents] of Object.entries(archive)) {
    assert.match(name, /^(?:[a-z]+\/)?[a-z0-9-]+\.[a-z0-9]+$/)
    const file = join(output, name)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, contents)
  }
  assert.deepEqual(await verifyFolder(output), { missing: [], bad: [] })
  const page = strFromU8(archive['index.html'])
  assert.ok(page.includes('MIT License'))
  assert.ok(!/https?:\/\/|\/api\//.test(page))
  assert.ok(page.includes(album.title))
  const files = Object.keys(archive)
  const metadata = JSON.parse(strFromU8(archive['album.json']))
  assert.equal(metadata.kind, album.kind)
  if (album.kind === 'family') {
    assert.equal(files.filter((f) => f.startsWith('photos/')).length, 5)
    assert.equal(files.filter((f) => f.startsWith('recordings/')).length, 3)
    assert.ok(page.includes('set his watch by the radio'))
    assert.equal(files.filter((f) => f.startsWith('clips/')).length, 1)
    assert.ok(page.includes('Mr Lau') && !page.includes('Thank you, Robin'))
  } else {
    assert.ok(
      page.includes('Alex') && page.includes('Jo') && !page.includes('Ah Ling'),
    )
  }
}
async function examine() {
  const family = await (await call('/api/album')).json()
  assert.equal(family.kind, 'family')
  assert.equal(family.spaces.length, 2)
  assert.equal(family.photos.length, 5)
  assert.equal(family.relationships.length, 5)
  assert.equal(family.clips.length, 1)
  assert.ok(family.markers.length >= 5)
  const person = (name) => family.people.find((p) => p.name === name).id
  const pinned = family.markers.find((m) => m.pinned)
  assert.equal(pinned.person_id, person('Ah Ling'))
  assert.equal(
    pinned.photo_id,
    family.photos.find((p) => p.taken === '1984').id,
  )
  const story = family.stories.find(
    (s) => !s.photo_id && s.narrator === 'Mr Lau',
  )
  assert.equal(story.voice.cues[0].speaker_id, person('Mr Lau'))
  assert.equal(story.voice.cues[0].subject_id, person('Ah Ling'))
  const mei = family.stories.find((s) => !s.photo_id && s.narrator === 'Mei')
  assert.equal(mei.voice.cues[0].speaker_id, person('Mei'))
  assert.equal(mei.voice.cues[0].subject_id, person('Mr Lau'))
  const work = family.spaces.find((album) => album.kind === 'workplace')
  const farewell = await (await call('/api/album?space=' + work.id)).json()
  assert.equal(farewell.stories.length, 2)
  assert.equal(farewell.photos.length, 0)
  for (const [kind, id] of [
    ['voice', story.id],
    ['voice', mei.id],
    ['clip', family.clips[0].id],
    ['preview', family.photos[0].id],
    ['original', family.photos[0].id],
  ]) {
    const path = '/api/media/' + kind + '/' + id
    await call(path, 401, { privateRequest: false })
    const response = await call(path, 206, { headers: { range: 'bytes=0-63' } })
    assert.equal((await response.arrayBuffer()).byteLength, 64)
    assert.match(response.headers.get('cache-control'), /no-store/)
  }
  await archive(family)
  await archive(farewell)
  return family.id
}
try {
  await choosePort()
  assert.match(cli('--version'), /^LifeStory \d+\.\d+\.\d+/)
  init('sample', true)
  staleDatabase()
  await start()
  assert.match(cli('stop-db', [], true), /web port is in use/)
  await publicAccess()
  await login()
  const id = await examine()
  await stop()
  console.log(
    'Checked two example albums, local media seeking and offline ZIP contents and checksums.',
  )
  const copy = join(scratch, 'restored')
  cpSync(env.LIFESTORY_HOME, copy, { recursive: true })
  env.LIFESTORY_HOME = copy
  assert.equal(statSync(copy).mode & 0o777, 0o700)
  chmodSync(copy, 0o755)
  cli('code', [], true)
  chmodSync(copy, 0o700)
  await start()
  await login()
  assert.equal(await examine(), id)
  await stop()
  console.log(
    'A stopped backup reopened at a new path with both albums and their media.',
  )
  init('empty')
  await start()
  await login()
  const empty = await (await call('/api/album')).json()
  assert.equal(empty.spaces.length, 1)
  for (const key of ['photos', 'stories', 'clips', 'people', 'members'])
    assert.equal(empty[key].length, 0)
  const details = join(scratch, 'example.json')
  writeFileSync(
    details,
    JSON.stringify({
      title: 'A quiet evening',
      taken: '1984',
      place: 'Hong Kong',
      caption: 'Example',
    }),
  )
  const paths = [join(web, 'public/supper.webp'), details]
  assert.match(cli('import', paths), /byteMatch: true/)
  assert.match(cli('import', paths), /duplicate: true/)
  const updated = await (await call('/api/album')).json()
  assert.equal(updated.photos.length, 1)
  assert.equal(updated.photos[0].title, 'A quiet evening')
  await stop()
  console.log('Empty install, CLI import and duplicate detection passed.')
  await demoMailOnly()
  await previousVersion()
} finally {
  if (server) await stop()
  rmSync(scratch, { recursive: true, force: true })
}
