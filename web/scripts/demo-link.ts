// Issue only a single-use invitation to the illustrated example. Never opens an album.
import { randomBytes } from 'node:crypto'
import { db } from '../lib/db'
import { origin } from '../lib/auth'
import { digest } from '../lib/storage'

async function issue() {
  const token = randomBytes(32).toString('base64url')
  const [row] =
    await db()`select lifestory.request_preview(${digest(token)},${digest('operator')},${digest('demo:' + token)},'demo') as ok`
  if (!row.ok) throw Error('Demo link limit reached. Try again next hour.')
  console.log(
    'Single-use example invitation (15 minutes):\n' +
      origin() +
      '/access#open/' +
      token,
  )
}
issue()
  .catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
  .finally(() => db().end())
