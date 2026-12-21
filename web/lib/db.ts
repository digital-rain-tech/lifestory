import { readFileSync } from 'node:fs'
import path from 'node:path'
import postgres from 'postgres'

function connect() {
  const common = {
    prepare: false,
    max: 3,
    idle_timeout: 30,
    connect_timeout: 12,
    query_timeout: 15,
    onnotice: () => {},
  }
  const socket = process.env.LIFESTORY_TEST_SOCKET
  if (socket) {
    if (
      process.env.VERCEL ||
      !path.isAbsolute(socket) ||
      !process.env.LIFESTORY_TEST_MEDIA
    )
      throw new Error('Incomplete test configuration')
    return postgres({
      ...common,
      path: socket,
      username: 'lifestory_app',
      database: 'postgres',
      ssl: false,
    })
  }
  const pathToSocket = process.env.LIFESTORY_SOCKET
  if (pathToSocket) {
    const password = process.env.LIFESTORY_DB_PASSWORD
    if (
      !password ||
      !path.isAbsolute(pathToSocket) ||
      process.env.LIFESTORY_DATABASE_URL
    )
      throw Error('Choose one database connection')
    return postgres({
      ...common,
      path: pathToSocket,
      username: 'lifestory_app',
      database: 'postgres',
      password,
      ssl: false,
    })
  }
  const url = process.env.LIFESTORY_DATABASE_URL
  if (!url) throw new Error('Missing LifeStory server configuration')
  const parsed = new URL(url)
  if (!/^lifestory_app(\.|$)/.test(parsed.username) || parsed.search)
    throw new Error('Use the dedicated LifeStory role')
  return postgres(url, {
    ...common,
    ssl: {
      ca: process.env.LIFESTORY_DB_CA
        ? readFileSync(
            /*turbopackIgnore: true*/ process.env.LIFESTORY_DB_CA,
            'utf8',
          )
        : undefined,
      rejectUnauthorized: true,
    },
  })
}
const cache = globalThis as typeof globalThis & {
  albumConnection?: ReturnType<typeof connect>
}
export const db = () => (cache.albumConnection ??= connect())
export type Tx = postgres.TransactionSql
export async function albumId(sql: Tx) {
  const [album] = await sql<[{ id: string }]>`select id from lifestory.albums`
  if (!album) throw new Error('Album needs provisioning')
  return album.id
}
