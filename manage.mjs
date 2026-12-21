// One isolated installation. This launcher never loads the development site's environment.
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import {
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  mkdirSync,
  realpathSync,
  lstatSync,
  unlinkSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = realpathSync(dirname(fileURLToPath(import.meta.url)))
const web = join(root, 'web')
const version = JSON.parse(
  readFileSync(join(web, 'package.json'), 'utf8'),
).version
let home = resolve(
  process.env.LIFESTORY_HOME || join(homedir(), '.local', 'share', 'lifestory'),
)
// Resolve existing parent links before guarding against data in a source checkout.
function canonical(path) {
  if (existsSync(path)) return realpathSync(path)
  if (dirname(path) === path)
    throw Error('Choose an accessible installation directory.')
  return join(canonical(dirname(path)), path.slice(dirname(path).length))
}
if (!existsSync(home) || !lstatSync(home).isSymbolicLink())
  home = canonical(home)
const conf = join(home, 'config.json')
const data = join(home, 'postgres')
const files = join(home, 'media')
const dbPort = '54918'
const socket = join(home, '.s.PGSQL.' + dbPort)
const cmd = process.argv[2]
const base = Object.fromEntries(
  ['HOME', 'USER', 'PATH', 'LANG', 'TMPDIR', 'TZ', 'PLAYWRIGHT_BROWSERS_PATH']
    .filter((k) => process.env[k])
    .map((k) => [k, process.env[k]]),
)
base.NEXT_TELEMETRY_DISABLED = '1'
const node = process.execPath
const next = join(web, 'node_modules/next/dist/bin/next')
const random = () => randomBytes(32).toString('base64url')
process.umask(0o077)
function run(program, args, env = base, input, options = {}) {
  const result = spawnSync(program, args, {
    cwd: web,
    env,
    stdio: [input ? 'pipe' : 'ignore', 'inherit', 'inherit'],
    input,
    ...options,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error('Command failed: ' + program)
  return result.stdout
}
function checkRoot() {
  if (
    home === '/' ||
    home === homedir() ||
    home === root ||
    home.startsWith(root + '/') ||
    home.includes('\n') ||
    home.includes('\r') ||
    home.includes(',') ||
    home.includes('\\') ||
    Buffer.byteLength(socket) > 101
  )
    throw Error(
      'Choose a short private LIFESTORY_HOME outside the source tree.',
    )
  if (!existsSync(home)) return
  const stat = lstatSync(home)
  const actual = realpathSync(home)
  if (
    !stat.isDirectory() ||
    stat.uid !== process.getuid() ||
    (stat.mode & 0o077) !== 0 ||
    actual === root ||
    actual.startsWith(root + '/')
  )
    throw Error(
      'LIFESTORY_HOME must be a private directory that you own (mode 700), outside the source tree.',
    )
}
function config() {
  if (!existsSync(conf)) throw Error('Run node manage.mjs init first.')
  const stat = lstatSync(conf)
  if (
    !stat.isFile() ||
    stat.uid !== process.getuid() ||
    (stat.mode & 0o077) !== 0
  )
    throw Error('config.json must be a private file you own (mode 600).')
  for (const dir of [files, data]) {
    if (!existsSync(dir)) continue
    const folder = lstatSync(dir)
    if (
      !folder.isDirectory() ||
      folder.uid !== process.getuid() ||
      (folder.mode & 0o077) !== 0
    )
      throw Error('Check ownership and permissions of the installation.')
  }
  const c = JSON.parse(readFileSync(conf, 'utf8'))
  if (
    ![c.ownerKey, c.password, c.admin].every(
      (x) => typeof x === 'string' && /^[\w-]{43}$/.test(x),
    )
  )
    throw Error('Check the local configuration.')
  const url = new URL(c.origin)
  if (
    url.origin !== c.origin ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(url.hostname))
    )
  )
    throw Error(
      'Use the exact HTTPS origin, or http://127.0.0.1:3187 locally, without a trailing slash.',
    )
  if (
    !Number.isInteger(c.port) ||
    c.port < 1024 ||
    c.port > 65535 ||
    (url.protocol === 'http:' && Number(url.port) !== c.port)
  )
    throw Error('Check the loopback port.')
  return c
}
function env(c) {
  const e = {
    ...base,
    LIFESTORY_ORIGIN: c.origin,
    LIFESTORY_OWNER_KEY: c.ownerKey,
    LIFESTORY_SOCKET: socket,
    LIFESTORY_DB_PASSWORD: c.password,
  }
  if (c.trustProxy === true) {
    if (!c.origin.startsWith('https://'))
      throw Error('Proxy configuration requires an HTTPS origin.')
    e.LIFESTORY_TRUST_PROXY = '1'
  }
  if (c.storage === 'local') e.LIFESTORY_MEDIA_DIR = files
  else if (c.storage === 'r2') {
    for (const k of [
      'R2_ACCOUNT_ID',
      'R2_BUCKET',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
    ]) {
      if (!process.env[k]) throw Error('Set ' + k + ' for R2 storage.')
      e[k] = process.env[k]
    }
  } else throw Error('Choose local or r2 storage in config.json.')
  if (c.mail === 'resend') {
    if (
      !c.origin.startsWith('https://') ||
      !process.env.RESEND_API_KEY ||
      !/^\S+@[^\s@]+\.[^\s@]+$/.test(c.sender || '')
    )
      throw Error('Configure an HTTPS origin, sender and Resend key.')
    e.RESEND_API_KEY = process.env.RESEND_API_KEY
    e.LIFESTORY_MAIL_FROM = c.sender
  } else if (c.mail !== 'disabled')
    throw Error('Configure mail as disabled or resend.')
  if (c.waitlist === true) {
    if (c.mail !== 'resend')
      throw Error('The optional waitlist needs email delivery.')
    e.LIFESTORY_WAITLIST = '1'
  }
  if (c.contact) {
    if (
      typeof c.contact !== 'string' ||
      c.contact.length > 160 ||
      /[\r\n]/.test(c.contact)
    )
      throw Error('Use a short public contact instruction in config.json.')
    e.LIFESTORY_CONTACT = c.contact
  }
  return e
}
const ctl = (...args) => run('pg_ctl', ['-w', '-D', data, ...args])
function sql(c, input, quiet = false) {
  return run(
    'psql',
    [
      '-X',
      '-q',
      '-w',
      '-v',
      'ON_ERROR_STOP=1',
      '-h',
      home,
      '-p',
      dbPort,
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-tA',
    ],
    { ...base, PGPASSWORD: c.admin },
    input,
    quiet ? { encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] } : {},
  )
}
function migrations(c, apply = false) {
  const dir = join(root, 'supabase/migrations')
  const names = readdirSync(dir)
    .filter((f) => /^\d{14}_lifestory_[a-z_]+\.sql$/.test(f))
    .sort()
  if (!names.length) throw Error('Missing database migrations')
  if (apply)
    sql(
      c,
      `create table if not exists public.lifestory_install_migrations (name text primary key);
    revoke all on public.lifestory_install_migrations from public;`,
    )
  const done = new Set(
    sql(c, 'select name from public.lifestory_install_migrations;', true)
      .trim()
      .split('\n')
      .filter(Boolean),
  )
  for (const f of done)
    if (!names.includes(f))
      throw Error('The database has migrations missing from this checkout.')
  for (const f of names) {
    if (done.has(f)) continue
    if (!apply)
      throw Error(
        'Database update required (' +
          f +
          '). Back up the stopped installation, then run node manage.mjs migrate before starting LifeStory.',
      )
    sql(
      c,
      'begin;\n' +
        readFileSync(join(dir, f), 'utf8') +
        "\ninsert into public.lifestory_install_migrations values ('" +
        f +
        "');\ncommit;",
    )
    console.log('Applied', f)
  }
}
let started = false
function databaseRunning() {
  const result = spawnSync('pg_ctl', ['-D', data, 'status'], {
    env: base,
    stdio: 'ignore',
  })
  if (result.error) throw result.error
  if (result.status === 0) return true
  if (result.status === 3) return false
  throw Error(
    'Cannot check the PostgreSQL data directory. Check the installation and PostgreSQL tools.',
  )
}
async function stopLeftoverDatabase(c) {
  if (!databaseRunning()) {
    console.log('This database is already stopped.')
    return
  }
  // Only operate on the instance authenticated through this installation's
  // socket. A saved process ID by itself cannot identify the server.
  const active = sql(c, 'show data_directory;', true).trim()
  if (!active || realpathSync(active) !== realpathSync(data))
    throw Error('Could not verify this installation’s database.')
  const port = createServer()
  try {
    port.listen(c.port, '127.0.0.1')
    await once(port, 'listening')
  } catch {
    throw Error(
      'The web port is in use. Stop the web app first with Ctrl+C or your service manager.',
    )
  }
  try {
    ctl('-m', 'fast', 'stop')
  } finally {
    port.close()
  }
}
function startDb() {
  // PostgreSQL handles any stale process file and crash recovery on startup.
  if (databaseRunning())
    throw Error(
      'PostgreSQL is already running here. Stop LifeStory first. If the web app has exited, run node manage.mjs stop-db.',
    )
  // Rebind the Unix socket when a stopped installation has been restored
  // at a different path. Keep operator settings in postgresql.conf.
  const managed = join(data, 'lifestory.conf')
  writeFileSync(
    managed,
    [
      "listen_addresses = ''",
      "unix_socket_directories = '" + home.replaceAll("'", "''") + "'",
      'unix_socket_permissions = 0700',
      'port = ' + dbPort,
      "log_statement = 'none'",
      "log_min_error_statement = 'panic'",
      '',
    ].join('\n'),
    { mode: 0o600 },
  )
  ctl('-l', join(home, 'postgres.log'), 'start')
  started = true
}
function stopDb() {
  if (!started) return
  ctl('-m', 'fast', 'stop')
  started = false
}
async function main() {
  if (cmd === '--version') {
    console.log('LifeStory ' + version)
    return
  }
  if (
    ![
      'init',
      'start',
      'code',
      'demo',
      'migrate',
      'import',
      'dev',
      'stop-db',
    ].includes(cmd)
  ) {
    console.log(
      'Run node manage.mjs init [--example], start, code, demo, migrate, dev, stop-db, --version or import <image> <details.json>.',
    )
    process.exitCode = cmd === '--help' ? 0 : 1
    return
  }
  checkRoot()
  if (typeof process.getuid !== 'function' || process.getuid() === 0)
    throw Error('Run as a normal user on macOS or Linux.')
  if (
    readdirSync(web).some((name) => name === '.env' || name.startsWith('.env.'))
  )
    throw Error('Keep environment files outside web/.')
  if (cmd !== 'stop-db' && !existsSync(next))
    throw Error(
      'Install the app first with pnpm --dir web install --frozen-lockfile --ignore-scripts.',
    )
  if (cmd === 'init') {
    if (process.argv.slice(3).some((a) => a !== '--example'))
      throw Error('Use init or init --example.')
    if (existsSync(home) && readdirSync(home).length)
      throw Error('This directory already has files. Nothing changed.')
    const port = Number(process.env.LIFESTORY_PORT || 3187)
    if (!Number.isInteger(port) || port < 1024 || port > 65535)
      throw Error('Choose a port from 1024 through 65535.')
    for (const tool of ['initdb', 'psql', 'pg_ctl', 'postgres']) {
      const version = run(tool, ['--version'], base, null, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'inherit'],
      })
      if (!/\b17\./.test(version))
        throw Error('Put PostgreSQL 17 tools first on PATH.')
    }
    mkdirSync(home, { mode: 0o700, recursive: true })
    checkRoot()
    mkdirSync(files, { mode: 0o700 })
    const settings = {
      origin: 'http://127.0.0.1:' + port,
      port,
      storage: 'local',
      mail: 'disabled',
      waitlist: false,
      contact: '',
      trustProxy: false,
      ownerKey: random(),
      password: random(),
      admin: random(),
    }
    writeFileSync(conf, JSON.stringify(settings, null, 2) + '\n', {
      flag: 'wx',
      mode: 0o600,
    })
    const c = config()
    const passwordFile = join(home, '.initdb-' + random())
    writeFileSync(passwordFile, c.admin + '\n', { flag: 'wx', mode: 0o600 })
    try {
      run('initdb', [
        '--no-locale',
        '--encoding=UTF8',
        '--auth-local=scram-sha-256',
        '--auth-host=reject',
        '--pwfile=' + passwordFile,
        '-U',
        'postgres',
        '-D',
        data,
      ])
    } finally {
      unlinkSync(passwordFile)
    }
    writeFileSync(
      join(data, 'postgresql.conf'),
      "\ninclude = 'lifestory.conf'\n",
      { flag: 'a' },
    )
    startDb()
    // The shared migrations refer to these three Supabase roles by name.
    sql(
      c,
      'create role anon; create role authenticated; create role service_role;',
    )
    migrations(c, true)
    sql(
      c,
      "alter role lifestory_app login password '" +
        c.password +
        "'; insert into lifestory.albums(title,principal) values ('Family album','lifestory_app');",
    )
    if (process.argv.includes('--example'))
      run(node, ['--import', 'tsx', 'scripts/seed-example.ts'], env(c))
    writeFileSync(join(home, 'ready'), '1\n', { flag: 'wx', mode: 0o600 })
    console.log('Ready. Private data directory:', home)
    console.log(
      'Run node manage.mjs start, then node manage.mjs code in a second terminal.',
    )
    return
  }
  if (!existsSync(join(home, 'ready')))
    throw Error(
      'No complete installation. Run node manage.mjs init in a new private directory.',
    )
  const c = config()
  if (cmd === 'stop-db') return stopLeftoverDatabase(c)
  if (cmd === 'code') {
    run(node, ['--import', 'tsx', 'scripts/access.ts'], {
      ...base,
      LIFESTORY_OWNER_KEY: c.ownerKey,
      LIFESTORY_ORIGIN: c.origin,
    })
    return
  }
  if (cmd === 'demo' || cmd === 'import') {
    if (!existsSync(socket)) throw Error('Start this instance first.')
    if (cmd === 'import' && process.argv.length !== 5)
      throw Error('Use import <image> <details.json>.')
    const args =
      cmd === 'demo'
        ? ['scripts/demo-link.ts']
        : [
            'scripts/import-photo.ts',
            ...process.argv.slice(3).map((a) => resolve(a)),
          ]
    run(node, ['--import', 'tsx', ...args], env(c))
    return
  }
  if (cmd === 'migrate') {
    startDb()
    migrations(c, true)
    return
  }
  const dev = cmd === 'dev'
  if (dev) {
    if (
      !c.origin.startsWith('http://') ||
      c.storage !== 'local' ||
      c.mail !== 'disabled'
    )
      throw Error(
        'Use a separate local installation with mail disabled for development.',
      )
    run(node, ['scripts/source.mjs'])
    run(node, ['build-demo.mjs'])
  } else {
    if (!existsSync(join(web, '.next/BUILD_ID')))
      throw Error('Build the app with pnpm --dir web build first.')
    run(node, ['scripts/source.mjs', '--check'])
  }
  const runtime = env(c)
  startDb()
  migrations(c)
  console.log(
    'LifeStory ' +
      version +
      ' • Open ' +
      c.origin +
      '/album  •  Use node manage.mjs code for your private sign-in code.',
  )
  const server = spawn(
    node,
    [
      next,
      ...(dev ? ['dev', '--webpack'] : ['start']),
      '--hostname',
      '127.0.0.1',
      '--port',
      String(c.port),
    ],
    { cwd: web, env: runtime, stdio: 'inherit' },
  )
  let stopping = false
  const stop = () => {
    stopping = true
    if (server.exitCode === null && !server.killed) server.kill('SIGTERM')
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  process.on('SIGHUP', stop)
  process.exitCode = await new Promise((yes, no) => {
    server.once('error', no)
    server.once('exit', (code, signal) => {
      const expected =
        stopping &&
        (code === 143 ||
          code === 130 ||
          signal === 'SIGTERM' ||
          signal === 'SIGINT')
      yes(expected ? 0 : (code ?? 1))
    })
  })
}
main()
  .catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
  .finally(stopDb)
