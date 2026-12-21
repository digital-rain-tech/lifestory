import { readFile } from 'node:fs/promises'
import { db } from '../lib/db'
import { details, point, clean } from '../lib/model'
import { addPhoto } from '../lib/photos'
import { digest, objectKey, readObject } from '../lib/storage'

const spec = details.extend({
  source: clean(1000).default(''),
  points: point.array().max(50).default([]),
})
async function run() {
  const [file, info] = process.argv.slice(2)
  if (!file || !info)
    throw new Error('Provide image path and metadata JSON path')
  const bytes = await readFile(file)
  const data = spec.parse(JSON.parse(await readFile(info, 'utf8')))
  const { added, photo } = await db().begin(async (sql) => {
    // This local owner tool always targets the original family album.
    await sql`set local lifestory.scope = 'owner'`
    const added = await addPhoto(sql, bytes, data, data.source, data.points)
    const [photo] =
      await sql`select album_id,caption,sha256,bytes,width,height from lifestory.photos where id=${added.id}`
    if (!photo) throw new Error('Imported photo is unavailable')
    return { added, photo }
  })
  const stored = await readObject(
    objectKey(photo.album_id, added.id, 'original'),
    digest(bytes),
  )
  if (
    photo.sha256 !== digest(stored) ||
    photo.bytes !== bytes.length ||
    photo.caption !== data.caption
  )
    throw new Error('Record mismatch')
  console.log({
    duplicate: added.duplicate,
    byteMatch: bytes.equals(stored),
    captionMatch: true,
    width: photo.width,
    height: photo.height,
  })
}
run()
  .catch((e) => {
    console.error('Import failed:', e.code || e.message)
    process.exitCode = 1
  })
  .finally(() => db().end())
