// Build and test a throwaway album without reading .env.local or using any cloud API.
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import {
  cpSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const root = resolve(web, '..')
const cli = createRequire(import.meta.url)
const next = cli.resolve('next/dist/bin/next')
const playwright = cli.resolve('@playwright/test/cli')
const folder = mkdtempSync(join(tmpdir(), 'ls-check-'))
const data = join(folder, 'db')
const app = join(folder, 'web')
const media = join(folder, 'media')
const port = 54916 // Each run uses its own Unix socket directory. No TCP listener.
const env = Object.fromEntries(
  [
    'PATH',
    'HOME',
    'USER',
    'TMPDIR',
    'LANG',
    'PLAYWRIGHT_BROWSERS_PATH',
    'LIFESTORY_TEST_BROWSER',
    'PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH',
  ]
    .filter((name) => process.env[name])
    .map((name) => [name, process.env[name]]),
)
Object.assign(env, {
  NEXT_TELEMETRY_DISABLED: '1',
  // Explicitly enable this optional feature for its isolated mailbox tests.
  LIFESTORY_WAITLIST: '1',
  LIFESTORY_TEST_SOCKET: join(folder, '.s.PGSQL.' + port),
  LIFESTORY_TEST_MEDIA: media,
  LIFESTORY_OWNER_KEY: randomBytes(32).toString('base64url'),
})
function run(program, args, cwd = web) {
  const result = spawnSync(program, args, { cwd, env, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0)
    throw Error(program + ' failed (' + result.status + ')')
}
const sql = (...args) =>
  run(
    'psql',
    [
      '-X',
      '-w',
      '-q',
      '-v',
      'ON_ERROR_STOP=1',
      '-h',
      folder,
      '-p',
      String(port),
      '-d',
      'postgres',
      '-U',
      'postgres',
      ...args,
    ],
    root,
  )
let postgres = false
let server
async function availablePort() {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const number = socket.address().port
  socket.close()
  await once(socket, 'close')
  return number
}
async function check() {
  if (Buffer.byteLength(env.LIFESTORY_TEST_SOCKET) > 100)
    throw Error('Choose a shorter TMPDIR for the test socket.')
  const httpPort = await availablePort()
  env.LIFESTORY_ORIGIN = 'http://127.0.0.1:' + httpPort
  mkdirSync(media, { mode: 0o700 })
  mkdirSync(app, { mode: 0o700 })
  for (const name of [
    'app',
    'lib',
    'components',
    'studio',
    'build-demo.mjs',
    'package.json',
    'next.config.ts',
    'tsconfig.json',
    'guides/Workplace-farewell.pdf',
    'public/supper.webp',
    'public/mediabunny-notice.txt',
    'public/ah-ling',
    'public/preview.html',
    'public/preview',
  ]) {
    cpSync(join(web, name), join(app, name), { recursive: true })
  }
  symlinkSync(join(web, 'node_modules'), join(app, 'node_modules'), 'dir')
  run('initdb', [
    '--no-sync',
    '--no-locale',
    '--encoding=UTF8',
    '--auth-local=trust',
    '--auth-host=reject',
    '-U',
    'postgres',
    '-D',
    data,
  ])
  // Only a socket inside the new private directory can reach this cluster.
  writeFileSync(
    join(data, 'postgresql.auto.conf'),
    [
      "listen_addresses = ''",
      "unix_socket_directories = '" + folder.replaceAll("'", "''") + "'",
      'port = ' + port,
      '',
    ].join('\n'),
    { mode: 0o600 },
  )
  run('pg_ctl', ['-D', data, '-l', join(folder, 'pg.log'), '-w', 'start'])
  postgres = true
  const checks = 'supabase/tests/lifestory/'
  const migrations = 'supabase/migrations/'
  // These roles are supplied by Supabase on the hosted database.
  sql(
    '-c',
    'create role anon; create role authenticated; create role service_role bypassrls',
  )
  sql('-v', 'rehearse=1', '-f', checks + 'run.sql')
  sql('-f', migrations + '20261217031028_lifestory_album.sql')
  sql('-v', 'rehearse=1', '-f', checks + 'waitlist.sql')
  sql('-f', migrations + '20261217041415_lifestory_waitlist.sql')
  sql('-v', 'rehearse_all=1', '-f', checks + 'members.sql')
  sql('-v', 'rehearse=1', '-f', checks + 'tree.sql')
  sql('-f', migrations + '20261217072920_lifestory_relationships.sql')
  sql('-f', migrations + '20261217072921_lifestory_clips.sql')
  sql('-v', 'rehearse=1', '-f', checks + 'members.sql')
  sql('-f', migrations + '20261217072922_lifestory_memberships.sql')
  sql('-f', migrations + '20261217072923_lifestory_chapters.sql')
  sql('-f', checks + 'members.sql')
  sql('-f', checks + 'tree.sql')
  sql('-f', checks + 'run.sql', '-f', checks + 'waitlist.sql')
  sql('-v', 'rehearse=1', '-f', checks + 'preview.sql')
  sql('-f', migrations + '20261217084000_lifestory_preview.sql')
  sql('-f', checks + 'preview.sql')
  sql('-v', 'rehearse=1', '-f', checks + 'contributions.sql')
  sql(
    '-1',
    '-f',
    migrations + '20261218003449_lifestory_workplace_contributions.sql',
  )
  sql('-f', checks + 'contributions.sql')
  sql('-v', 'rehearse=1', '-f', checks + 'messages.sql')
  sql(
    '-1',
    '-f',
    migrations + '20261219090000_lifestory_messages_and_question_details.sql',
  )
  sql('-f', checks + 'messages.sql')
  sql('-v', 'rehearse=1', '-f', checks + 'scope.sql')
  sql(
    '-1',
    '-f',
    migrations + '20261219223000_lifestory_explicit_album_scope.sql',
  )
  sql('-f', checks + 'scope.sql')
  sql('-v', 'rehearse=1', '-f', checks + 'faces.sql')
  sql('-1', '-f', migrations + '20261220000018_lifestory_face_review.sql')
  sql('-f', checks + 'faces.sql')
  sql('-v', 'rehearse=1', '-f', checks + 'voice.sql')
  sql('-1', '-f', migrations + '20261220003338_lifestory_family_voice.sql')
  sql('-f', checks + 'voice.sql')
  sql('-v', 'rehearse=1', '-f', checks + 'facts.sql')
  sql('-1', '-f', migrations + '20261220044027_lifestory_shared_details.sql')
  sql('-f', checks + 'facts.sql')
  sql('-f', checks + 'faces.sql')
  sql('-f', checks + 'contributions.sql', '-f', checks + 'messages.sql')
  sql(
    '-f',
    checks + 'members.sql',
    '-f',
    checks + 'tree.sql',
    '-f',
    checks + 'run.sql',
  )
  if (process.argv.includes('--sql')) return
  sql(
    '-c',
    "alter role lifestory_app login; insert into lifestory.albums(title,principal) values ('Test album','lifestory_app')",
  )
  writeFileSync(
    join(folder, 'photo.json'),
    JSON.stringify({
      title: 'Dinner at home',
      place: 'Hong Kong',
      taken: '1970s',
      caption: 'Synthetic sample for layout checks.',
      points: [
        { x: 0.25, y: 0.397 },
        { x: 0.481, y: 0.553 },
        { x: 0.795, y: 0.374 },
      ],
    }),
  )
  run(process.execPath, [
    '--import',
    'tsx',
    'scripts/import-photo.ts',
    'public/supper.webp',
    join(folder, 'photo.json'),
  ])
  // Webpack handles the symlinked dependencies without a second install.
  run(process.execPath, ['build-demo.mjs'], app)
  run(process.execPath, [next, 'build', '--webpack'], app)
  server = spawn(
    process.execPath,
    [next, 'start', '-H', '127.0.0.1', '-p', String(httpPort)],
    { cwd: app, env, stdio: 'inherit' },
  )
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error('The isolated server stopped.')
    const page = await fetch(env.LIFESTORY_ORIGIN + '/album', {
      signal: AbortSignal.timeout(3000),
    }).catch(() => null)
    if (page?.ok && (await page.text()).includes('Sign-in code')) break
    if (i === 99) throw Error('The isolated album did not start.')
    await delay(150)
  }
  const specs = process.argv.slice(2)
  if (specs.some((file) => !/^tests\/[a-z-]+\.spec\.ts$/.test(file)))
    throw Error('Specify a test file under tests/')
  run(process.execPath, [playwright, 'test', ...specs])
}
try {
  await check()
} finally {
  if (server && server.exitCode === null) {
    const closed = once(server, 'exit')
    server.kill('SIGTERM')
    await closed
  }
  if (postgres) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop'])
  // This path always comes directly from mkdtempSync, never from an input.
  rmSync(folder, { recursive: true, force: true })
}
