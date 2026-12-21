// Build the checked-in browser notices from a clean, frozen pnpm install.
// Only package names and upstream license files are included, never local paths.
import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const web = fileURLToPath(new URL('../', import.meta.url))
const contents = (f) => readFileSync(f, 'utf8').trim()
const json = (f) => JSON.parse(contents(f))
const packages = new Map()
const texts = new Map()
const notice =
  /^(license|licence|copying|copyright|notice|third[-_]?party[-_]?notices?)([.-].*)?$/i
function record(label, text) {
  const match = texts.get(text) ?? new Set()
  match.add(label)
  texts.set(text, match)
}
function collect(folder, label) {
  let count = 0
  for (const file of readdirSync(folder, { withFileTypes: true })) {
    if (!file.isFile() || !notice.test(file.name)) continue
    const text = contents(join(folder, file.name))
    if (text.includes('\u0000') || text.includes('\uFFFD'))
      throw Error('Review license encoding in ' + label)
    record(label, text)
    count++
  }
  return count
}
function find(start, name) {
  for (let dir = start; dir !== dirname(dir); dir = dirname(dir)) {
    const candidate = join(dir, 'node_modules', name)
    if (existsSync(join(candidate, 'package.json')))
      return realpathSync(candidate)
  }
}
function visit(start, name, optional = false) {
  const dir = find(start, name)
  if (!dir) {
    if (optional) return
    throw Error('Missing dependency ' + name)
  }
  const pkg = json(join(dir, 'package.json'))
  const label = pkg.name + '@' + pkg.version
  if (packages.has(label)) return
  // Native tools stay on the server. These platform variants are installed
  // separately by pnpm and are not embedded in the downloadable source.
  if (
    pkg.os ||
    pkg.cpu ||
    /^(@next\/safe-image-optimization-|@next\/swc-|@img\/sharp-|@emnapi\/|@napi-rs\/|@tybys\/)/.test(
      name,
    )
  )
    return
  packages.set(label, pkg.license ?? 'See notice')
  if (!collect(dir, label)) {
    if (['server-only', 'client-only'].includes(name))
      record(label, contents(join(web, 'node_modules/react/LICENSE')))
    else if (pkg.license === 'Unlicense')
      record(label, 'The Unlicense\nhttps://unlicense.org/')
    else throw Error('Check the license for ' + label)
  }
  for (const dep of Object.keys(pkg.dependencies ?? {})) visit(dir, dep)
  for (const dep of Object.keys(pkg.optionalDependencies ?? {}))
    visit(dir, dep, true)
}
for (const pkg of Object.keys(json(join(web, 'package.json')).dependencies))
  visit(web, pkg)
const next = join(web, 'node_modules/next/dist/compiled')
for (const sub of readdirSync(next, { withFileTypes: true }))
  if (sub.isDirectory()) collect(join(next, sub.name), 'Next.js / ' + sub.name)
const fonts = join(web, 'public/preview/fonts')
for (const file of readdirSync(fonts).filter((x) => x.endsWith('-OFL.txt')))
  record(file.replace('-OFL.txt', '.woff2'), contents(join(fonts, file)))
record(
  'Mediabunny source and license',
  contents(join(web, 'public/mediabunny-notice.txt')),
)
const sections = [
  'LifeStory  /  GNU Affero General Public License v3 only\n\nUse the Source code link on this site to download the application and license.\nThe MIT license for the offline viewer is separate. Album contents belong to their respective creators.\n\nNo warranty is provided. See LICENSE in the source archive.',
  contents(join(web, '../LICENSE')),
  'Runtime package metadata (excluding platform-specific native binaries)\n\n' +
    [...packages.keys()]
      .sort()
      .map((key) => key + '   ' + packages.get(key))
      .join('\n'),
  'The following text includes upstream notices from installed web dependencies, fonts and Next.js compiled packages. Some entries apply only to optional features or server code. Build tools, native binaries and their dependencies are installed separately. See NOTICE in the source archive.',
]
for (const [text, labels] of [...texts].sort(([a], [b]) =>
  a < b ? -1 : a > b ? 1 : 0,
))
  sections.push([...labels].sort().join('\n') + '\n\n' + text)
const output = sections.join('\n\n' + '='.repeat(72) + '\n\n') + '\n'
const destination = join(web, 'public/notices.txt')
if (process.argv.includes('--check')) {
  if (readFileSync(destination, 'utf8') !== output)
    throw Error('Refresh the reviewed notices with pnpm notices')
} else writeFileSync(destination, output)
console.log(
  packages.size + ' runtime packages, ' + texts.size + ' distinct notices',
)
