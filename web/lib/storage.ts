import { AwsClient } from 'aws4fetch'
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { join, dirname, isAbsolute } from 'node:path'

export const digest = (value: Uint8Array | string) =>
  createHash('sha256').update(value).digest('hex')
export type Variant = 'original' | 'preview' | 'thumbnail' | 'voice' | 'clip'
export function objectKey(album: string, id: string, variant: Variant) {
  if (![album, id].every((x) => /^[a-f0-9-]{36}$/.test(x)))
    throw new Error('Invalid media identifier')
  return ['v1', album, id, variant].join('/')
}
function localFile(key: string) {
  if (
    !/^v1\/[a-f0-9-]{36}\/[a-f0-9-]{36}\/(original|preview|thumbnail|voice|clip)$/.test(
      key,
    )
  )
    throw Error('Unexpected media key')
  const local = process.env.LIFESTORY_MEDIA_DIR
  if (local) {
    if (
      !isAbsolute(local) ||
      process.env.VERCEL ||
      process.env.R2_ACCOUNT_ID ||
      process.env.LIFESTORY_TEST_SOCKET ||
      process.env.LIFESTORY_TEST_MEDIA
    )
      throw Error('Choose one private storage backend')
    return join(local, key)
  }
  const folder = process.env.LIFESTORY_TEST_MEDIA
  if (!process.env.LIFESTORY_TEST_SOCKET && !folder) return
  if (
    process.env.VERCEL ||
    !folder ||
    !isAbsolute(folder) ||
    !process.env.LIFESTORY_TEST_SOCKET
  )
    throw new Error('Incomplete test configuration')
  return join(folder, key)
}
function r2Target(key: string) {
  const {
    R2_ACCOUNT_ID: account,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
    R2_BUCKET: bucket,
  } = process.env
  if (
    !account?.match(/^[a-f0-9]{32}$/) ||
    !bucket?.match(/^[a-z0-9-]+$/) ||
    !accessKeyId ||
    !secretAccessKey
  )
    throw new Error('Missing private R2 configuration')
  const s3 = new AwsClient({
    accessKeyId,
    secretAccessKey,
    region: 'auto',
    service: 's3',
    retries: 2,
  })
  const url =
    'https://' + account + '.r2.cloudflarestorage.com/' + bucket + '/' + key
  return { s3, url }
}

// Call only with an object key derived from an authorized database row.
// Originals and ZIPs are verified server-side and never get bearer URLs.
export async function signedView(key: string) {
  if (
    !/^v1\/[a-f0-9-]{36}\/[a-f0-9-]{36}\/(preview|thumbnail|voice|clip)$/.test(
      key,
    )
  )
    throw new Error('Unexpected media view')
  if (localFile(key)) return null
  const { s3, url } = r2Target(key)
  const request = await s3.sign(url + '?X-Amz-Expires=60', {
    method: 'GET',
    aws: { signQuery: true },
  })
  return request.url
}

async function request(
  key: string,
  method: 'PUT' | 'GET' | 'DELETE',
  body?: Buffer,
  mime?: string,
) {
  const { s3, url } = r2Target(key)
  const response = await s3.fetch(url, {
    method,
    redirect: 'error',
    cache: 'no-store',
    ...(body
      ? {
          body: new Uint8Array(body),
          headers: {
            'Content-Type': mime!,
            'Cache-Control': 'private, no-store',
            'If-None-Match': '*',
            'X-Amz-Content-Sha256': digest(body),
          },
        }
      : {}),
    signal: AbortSignal.timeout(method === 'DELETE' ? 8000 : 30000),
  })
  if (!response.ok)
    throw new Error(
      'Private storage ' + method + ' returned ' + response.status,
    )
  return response
}
export async function removeObject(key: string) {
  const file = localFile(key)
  if (file) await rm(/*turbopackIgnore: true*/ file, { force: true })
  else await request(key, 'DELETE')
}
export async function readObject(key: string, expectedHash?: string) {
  const file = localFile(key)
  const buffer = file
    ? await readFile(/*turbopackIgnore: true*/ file)
    : Buffer.from(await (await request(key, 'GET')).arrayBuffer())
  if (expectedHash && digest(buffer) !== expectedHash)
    throw new Error('Stored file checksum differs')
  return buffer
}
export async function writeObject(key: string, contents: Buffer, mime: string) {
  const file = localFile(key)
  if (file) {
    await mkdir(dirname(file), { recursive: true, mode: 0o700 })
    await writeFile(file, contents, { flag: 'wx', mode: 0o600 })
  } else {
    await request(key, 'PUT', contents, mime)
  }
  // Confirm the stored bytes before recording a link in Postgres.
  await readObject(key, digest(contents))
}
