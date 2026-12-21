// Only put reviewed source in this public, unauthenticated download.
// Do not build archives by walking the working directory or by querying Git.
import {
  readFileSync,
  writeFileSync,
  readdirSync,
  renameSync,
  lstatSync,
  realpathSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { zipSync } from 'fflate'

const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url)))
const manifest = 'SOURCE_FILES.json'
const destination = 'web/public/lifestory-source.zip'
const generated = new Set([
  destination,
  'web/studio/demo.html',
  'web/next-env.d.ts',
  // Next.js writes local editor instructions on the first dev start.
  'web/AGENTS.md',
])
const fixed = new Set([
  'PRODUCT.md',
  'README.md',
  'ROADMAP.md',
  'LICENSE',
  'NOTICE',
  'CONTRIBUTING.md',
  'UBUNTU.md',
  'check.sh',
  'manage.mjs',
  '.gitattributes',
  '.gitignore',
  manifest,
])
const ignoreDirectories = new Set([
  'node_modules',
  '.next',
  '.git',
  '.artifacts',
  'test-results',
  'coverage',
  'playwright-report',
  '__pycache__',
  '.venv',
])
export function valid(name) {
  if (typeof name !== 'string' || name.length > 220 || generated.has(name))
    return false
  if (fixed.has(name)) return true
  if (!/^(web|supabase)\//.test(name)) return false
  const pieces = name.split('/')
  if (
    pieces.some(
      (part) =>
        !/^[-a-zA-Z0-9_()[\]@][-a-zA-Z0-9_.()[\]@]*$/.test(part) ||
        ignoreDirectories.has(part) ||
        part.includes('..'),
    )
  )
    return false
  if (
    /(?:^|\/)(?:config|credentials|secrets?|settings|passwords?)\.json$/i.test(
      name,
    )
  )
    return false
  if (
    name.startsWith('web/public/') &&
    !/^web\/public\/(?:(?:preview\/|ah-ling\/)[\w/.-]+|preview\.html|supper\.webp|notices\.txt|mediabunny-notice\.txt)$/.test(
      name,
    )
  )
    return false
  if (name.startsWith('supabase/'))
    return /^supabase\/(migrations|tests\/lifestory)\/\w+\.sql$/.test(name)
  if (/\.(?:mp4|webp|mp3|woff2|pdf)$/.test(name))
    return /^web\/(?:public\/(?:ah-ling\/[\w-]+\.(?:mp4|webp|mp3)|preview\/(?:voice\/[\w-]+\.mp3|fonts\/[\w-]+\.woff2)|supper\.webp)|guides\/Workplace-farewell\.pdf)$/.test(
      name,
    )
  return /(?:\.(?:mjs|js|ts|tsx|json|md|css|svg|html|txt|py)|\/pnpm-lock\.yaml|\/LICENSE)$/.test(
    name,
  )
}
export function readRegular(base, name) {
  if (!valid(name)) throw Error('Disallowed source path. Review the manifest.')
  let current = base
  for (const segment of name.split('/')) {
    current = join(current, segment)
    if (lstatSync(current).isSymbolicLink())
      throw Error('Symlink in source path: ' + name)
  }
  if (!lstatSync(current).isFile())
    throw Error('Expected a regular file: ' + name)
  return new Uint8Array(readFileSync(current))
}
function verifyCoverage(folder, reviewed) {
  for (const entry of readdirSync(join(root, folder), {
    withFileTypes: true,
  })) {
    const name = folder + '/' + entry.name
    if (entry.isSymbolicLink()) throw Error('Unexpected symlink: ' + name)
    if (
      entry.isDirectory() &&
      ignoreDirectories.has(entry.name) &&
      !name.startsWith('web/public/')
    )
      continue
    if (
      (entry.isFile() && generated.has(name)) ||
      entry.name.endsWith('.tsbuildinfo') ||
      entry.name === '.DS_Store' ||
      /^\.source-[0-9]+\.tmp$/.test(entry.name)
    )
      continue
    if (entry.isDirectory()) verifyCoverage(name, reviewed)
    else if (!reviewed.has(name))
      throw Error(
        'Unlisted file. Review it or move it outside the source tree: ' + name,
      )
  }
}
export function source() {
  const list = JSON.parse(
    Buffer.from(readRegular(root, manifest)).toString('utf8'),
  )
  if (
    !Array.isArray(list) ||
    list.some((name, i) => !valid(name) || (i > 0 && list[i - 1] >= name))
  )
    throw Error('Expected an alphabetized list of unique source paths')
  const reviewed = new Set(list)
  for (const name of fixed)
    if (!reviewed.has(name)) throw Error('Missing ' + name)
  for (const folder of ['web', 'supabase']) verifyCoverage(folder, reviewed)
  const files = Object.create(null)
  for (const name of list) {
    const content = readRegular(root, name)
    const executable = name === 'web/vendor/lifestory-album/src/cli.js'
    files['lifestory/' + name] = [
      content,
      {
        level: /\.(mp4|mp3|woff2|webp)$/.test(name) ? 0 : 6,
        mtime: new Date(2000, 0, 1, 0, 0, 0),
        os: 3,
        attrs: ((executable ? 0o100755 : 0o100644) << 16) >>> 0,
      },
    ]
  }
  return Buffer.from(zipSync(files))
}
if (
  process.argv[1] &&
  pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url
) {
  const buffer = source()
  const file = join(root, destination)
  const hash = createHash('sha256').update(buffer).digest('hex')
  const stamp = join(root, 'web/.next/lifestory-source.sha256')
  if (process.argv.includes('--check') || process.argv.includes('--stamp')) {
    if (!lstatSync(file).isFile() || !buffer.equals(readFileSync(file)))
      throw Error('Stale source download. Rebuild before serving.')
    if (process.argv.includes('--stamp')) writeFileSync(stamp, hash + '\n')
    else if (readFileSync(stamp, 'utf8').trim() !== hash)
      throw Error(
        'The app build and the source archive differ. Rebuild before serving.',
      )
  } else {
    const temp = join(dirname(file), '.source-' + process.pid + '.tmp')
    writeFileSync(temp, buffer, { flag: 'wx' })
    renameSync(temp, file)
  }
  console.log('Source archive SHA-256', hash)
}
