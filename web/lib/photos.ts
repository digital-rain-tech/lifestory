import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { imageLimit, InputError, type Details } from './model'
import { albumId, type Tx } from './db'
import { digest, objectKey, writeObject } from './storage'

export async function previews(bytes: Buffer) {
  if (!bytes.length || bytes.length > imageLimit)
    throw new InputError('Choose a photo up to 16 MB.')
  try {
    const image = sharp(bytes, {
      limitInputPixels: 55_000_000,
      failOn: 'error',
    })
    const meta = await image.metadata()
    const mime = (
      { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as Record<
        string,
        string
      >
    )[meta.format]
    if (!mime || (meta.pages ?? 1) > 1) throw new Error('Unsupported format')
    const sized = (size: number, quality: number) =>
      image
        .clone()
        .rotate()
        .resize({
          width: size,
          height: size,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality })
        .toBuffer({ resolveWithObject: true })
    const [candidate, small] = await Promise.all([
      sized(2000, 92),
      sized(480, 82),
    ])
    // Guest replies embed the preview as base64. Leave room for the JSON
    // envelope, even for high-entropy PNGs with a full alpha channel.
    const large =
      candidate.data.length > 3 * 1024 * 1024
        ? await sized(1000, 85)
        : candidate
    return {
      width: large.info.width,
      height: large.info.height,
      mime,
      preview: large.data,
      thumbnail: small.data,
    }
  } catch {
    throw new InputError('Use a still JPEG, PNG or WebP up to 55 megapixels.')
  }
}

export async function addPhoto(
  sql: Tx,
  bytes: Buffer,
  details: Details,
  source = '',
  initialPoints: { x: number; y: number }[] = [],
) {
  const hash = digest(bytes)
  const [duplicate] =
    await sql`select id from lifestory.photos where sha256=${hash}`
  if (duplicate) return { id: duplicate.id as string, duplicate: true }
  const [a, view] = await Promise.all([albumId(sql), previews(bytes)])
  const id = randomUUID()
  await Promise.all([
    writeObject(objectKey(a, id, 'original'), bytes, view.mime),
    writeObject(objectKey(a, id, 'preview'), view.preview, 'image/webp'),
    writeObject(objectKey(a, id, 'thumbnail'), view.thumbnail, 'image/webp'),
  ])
  return await sql.begin(async (tx) => {
    const [saved] =
      await tx`insert into lifestory.photos (album_id,id,title,place,taken,caption,format,digitized,chapter_id,source,sha256,mime,bytes,width,height)
  values (${a},${id},${details.title},${details.place},${details.taken},${details.caption},${details.format},${details.digitized},${details.chapter_id},${source},${hash},${view.mime},${bytes.length},${view.width},${view.height})
  on conflict (album_id,sha256) do nothing returning id`
    if (!saved) {
      const [prior] =
        await tx`select id from lifestory.photos where sha256=${hash}`
      return { id: prior.id as string, duplicate: true }
    }
    if (initialPoints.length)
      await tx`insert into lifestory.markers ${tx(initialPoints.map((p) => ({ ...p, album_id: a, photo_id: id })))}`
    return { id, duplicate: false }
  })
}
