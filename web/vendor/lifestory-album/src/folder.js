import { createHash, randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { mediaPath, parseAlbum } from './parse.js'
import { renderPage } from './page.js'
import { renderText } from './text.js'

const documents = ['index.html', 'album.json', 'messages.txt']

// Only the exporter's own file names, so a hand-edited checksums.txt can
// never make this tool read or write outside the folder.
/** @param {string} file */
function albumFile(file) {
  if (!documents.includes(file) && !mediaPath.test(file))
    throw new Error('Not an album file: ' + file)
  return file
}

// A ZIP can carry symbolic links, and unzip restores them. Refuse a link
// anywhere on the path, and anything that is not a regular file.
/**
 * @param {string} root the folder, already resolved with realpath
 * @param {string} file
 */
async function regularFile(root, file) {
  const target = join(root, file)
  let path = root
  for (const part of file.split('/')) {
    path = join(path, part)
    const info = await lstat(path)
    if (info.isSymbolicLink())
      throw new Error('Refusing to follow a link: ' + file)
    if (path === target ? !info.isFile() : !info.isDirectory())
      throw new Error('Not a regular file: ' + file)
  }
  return target
}

// Write beside the target, then rename over it: rename replaces a link
// instead of writing through it.
/**
 * @param {string} root
 * @param {string} file
 * @param {string} content
 */
async function replaceFile(root, file, content) {
  const temporary = join(
    root,
    '.' + file + '.' + randomBytes(6).toString('hex') + '.tmp',
  )
  try {
    await writeFile(temporary, content, { flag: 'wx' })
    await rename(temporary, join(root, file))
  } catch (e) {
    await rm(temporary, { force: true })
    throw e
  }
}

/** @param {string} path */
async function sha256(path) {
  const hash = createHash('sha256')
  await pipeline(createReadStream(path), hash)
  return hash.digest('hex')
}

/** @param {string} text */
function checksumLines(text) {
  return text
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      const match = /^([0-9a-f]{64}) {2}(.+)$/.exec(line)
      if (!match) throw new Error('Unreadable line in checksums.txt: ' + line)
      return { sha256: match[1], file: albumFile(match[2]) }
    })
}

/**
 * @param {string} root
 * @returns {Promise<string | null>} null when there is no checksums.txt
 */
async function readChecksums(root) {
  try {
    return await readFile(await regularFile(root, 'checksums.txt'), 'utf8')
  } catch (e) {
    if (/** @type {NodeJS.ErrnoException} */ (e).code === 'ENOENT') return null
    throw e
  }
}

/**
 * Check every file listed in checksums.txt.
 * @param {string} dir
 * @returns {Promise<{ bad: string[], missing: string[] }>}
 */
export async function verifyFolder(dir) {
  const root = await realpath(dir)
  const text = await readChecksums(root)
  if (text === null) throw new Error('No checksums.txt in ' + dir)
  const lines = checksumLines(text)
  if (!lines.some((line) => line.file === 'album.json'))
    throw new Error('checksums.txt does not list album.json')
  /** @type {{ bad: string[], missing: string[] }} */
  const result = { bad: [], missing: [] }
  for (const line of lines) {
    try {
      const path = await regularFile(root, line.file)
      if ((await sha256(path)) !== line.sha256) result.bad.push(line.file)
    } catch (e) {
      if (/** @type {NodeJS.ErrnoException} */ (e).code !== 'ENOENT') throw e
      result.missing.push(line.file)
    }
  }
  return result
}

/**
 * Rebuild index.html and messages.txt from album.json and update their
 * lines in checksums.txt. album.json itself is never rewritten.
 * @param {string} dir
 */
export async function renderFolder(dir) {
  const root = await realpath(dir)
  const album = parseAlbum(
    JSON.parse(await readFile(await regularFile(root, 'album.json'), 'utf8')),
  )
  const text = await readChecksums(root)
  const lines = text === null ? [] : checksumLines(text)
  for (const [file, content] of [
    ['index.html', renderPage(album)],
    ['messages.txt', renderText(album)],
  ]) {
    await replaceFile(root, file, content)
    const digest = createHash('sha256').update(content).digest('hex')
    const existing = lines.find((line) => line.file === file)
    if (existing) existing.sha256 = digest
    else lines.push({ sha256: digest, file })
  }
  await replaceFile(
    root,
    'checksums.txt',
    lines.map((line) => line.sha256 + '  ' + line.file).join('\n') + '\n',
  )
}
