import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  symlinkSync,
  readFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { valid, readRegular, source } from '../scripts/source.mjs'

test('a source download excludes private configuration, data, generated output and links', (t) => {
  for (const name of [
    '.git/config',
    '.env',
    'web/.env.local',
    'web/public/../../private.ts',
    'web/credentials.json',
    'web/config.json',
    'web/node_modules/a/package.json',
    '/web/lib/app.ts',
    'web/.next/build-manifest.json',
    'web/public/photo.jpg',
    'web/public/private-notes.txt',
    'web/public/lifestory-source.zip',
    'web/studio/demo.html',
    'web/AGENTS.md',
    'web/test-results/trace.json',
    'web/public/data.db',
    'supabase/seed.sql',
    'web/app/a\\b.ts',
  ])
    assert.equal(valid(name), false, name)
  const root = mkdtempSync(join(tmpdir(), 'ls-list-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  mkdirSync(join(root, 'web'))
  mkdirSync(join(root, 'other'))
  writeFileSync(join(root, 'other', 'notes.ts'), 'example')
  symlinkSync(join(root, 'other'), join(root, 'web', 'nested'))
  symlinkSync(join(root, 'other', 'notes.ts'), join(root, 'web', 'notes.ts'))
  for (const name of ['web/nested/notes.ts', 'web/notes.ts'])
    assert.throws(() => readRegular(root, name), /Symlink/)
})
test('the download has the complete reviewed file set and exact bytes', () => {
  const archive = unzipSync(source())
  const names = JSON.parse(readFileSync('../SOURCE_FILES.json', 'utf8'))
  assert.deepEqual(
    Object.keys(archive).sort(),
    names.map((path) => 'lifestory/' + path),
  )
  for (const name of names) {
    const file = readFileSync('../' + name)
    assert.ok(file.equals(archive['lifestory/' + name]), name)
  }
  for (const name of [
    '.gitattributes',
    'PRODUCT.md',
    'ROADMAP.md',
    'LICENSE',
    'NOTICE',
    'manage.mjs',
    'UBUNTU.md',
    'check.sh',
    'web/vendor/lifestory-album/LICENSE',
    'web/scripts/source.mjs',
    'web/pnpm-lock.yaml',
    'web/scripts/guide.mjs',
    'web/scripts/speech.py',
    'web/scripts/example-art.ts',
    'web/scripts/example-media.ts',
  ])
    assert.ok(names.includes(name), name)
})
