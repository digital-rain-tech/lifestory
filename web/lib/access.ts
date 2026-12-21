import type { NextRequest } from 'next/server'
import { cookieName, memberDevice, validSession } from './auth'
import type { Action } from './actions'
import { db, type Tx } from './db'
import { checkOrigin } from './http'
import { editor, InputError, uuid, type Access, type Space } from './model'
import { digest } from './storage'

export const denied = () =>
  new InputError('You don’t have access to do that.', 403)
const locked = () => new InputError('Unlock your album to continue.', 401)

// Owners can choose their own albums by URL, even in simultaneous tabs. The URL
// can never switch a member to another album or grant an unverified owner role.
function credentials(req: NextRequest) {
  checkOrigin(req)
  const cookie = req.cookies.get(cookieName())?.value
  const device = memberDevice(cookie)
  if (!device && !validSession(cookie)) throw locked()
  const requested = req.nextUrl.searchParams.get('space')
  if (requested !== null) uuid.parse(requested)
  const scope = device
    ? 'member:' + digest(device)
    : requested
      ? 'owner:' + requested
      : 'owner'
  return { scope, requested, device }
}
export type Actor = Access & Pick<Space, 'kind'>
export type Context = { sql: Tx; actor: Actor }

export function withAlbum<T>(
  req: NextRequest,
  handler: (context: Context) => Promise<T>,
) {
  const { scope, requested, device } = credentials(req)
  return db().begin(async (sql) => {
    await sql`select set_config('lifestory.scope',${scope},true)`
    const [actor] = await sql<
      Actor[]
    >`select u.*,a.kind from lifestory.actor() u join lifestory.albums a on a.id=u.space`
    if (!actor) throw device ? locked() : denied()
    if (requested && requested !== actor.space) throw denied()
    const expected = req.headers.get('x-album-actor')
    if (
      expected &&
      expected !== [actor.space, actor.member ?? 'owner'].join('/')
    )
      throw new InputError(
        'Your sign-in changed. Reopen the album before saving.',
        409,
      )
    return handler({ sql, actor })
  })
}
export function allowChange(user: Actor, data: Action) {
  if (!editor(user.authority)) {
    if (user.authority !== 'contributor') throw denied()
    const add = ['add', 'clip', 'story', 'message', 'voice'].includes(data.type)
    const personal =
      user.kind === 'workplace' &&
      user.member !== null &&
      (['edit', 'editClip', 'amend'].includes(data.type) ||
        (data.type === 'delete' &&
          ['photo', 'story', 'clip'].includes(data.item)))
    const shared = user.kind === 'family' && data.type === 'facts' && !data.copy
    if (!add && !personal && !shared) throw denied()
    if (data.type === 'story' && data.question) throw denied()
  }
  if (data.type === 'newAlbum' && user.authority !== 'owner') throw denied()
  if (
    data.type === 'invite' &&
    user.authority !== 'owner' &&
    data.authority === 'organizer'
  )
    throw denied()
  if (
    user.kind !== 'workplace' &&
    ['chapter', 'delete', 'editQuestion', 'message'].includes(data.type)
  )
    throw denied()
  if (
    user.kind === 'workplace' &&
    [
      'connect',
      'disconnect',
      'importTree',
      'face',
      'voice',
      'credits',
      'facts',
    ].includes(data.type)
  )
    throw denied()
}

// Reject an edit before processing any submitted tags or content.
// Row security checks membership again at the time of the write.
export async function checkAuthor({ sql, actor }: Context, data: Action) {
  if (actor.authority !== 'contributor') return
  let own
  switch (data.type) {
    case 'edit':
      ;[own] =
        await sql`select 1 from lifestory.photos where album_id=${actor.space} and id=${data.photo} and created_by=${actor.member}`
      break
    case 'editClip':
      ;[own] =
        await sql`select 1 from lifestory.clips where album_id=${actor.space} and id=${data.clip} and created_by=${actor.member}`
      break
    case 'amend':
      ;[own] =
        await sql`select 1 from lifestory.stories where album_id=${actor.space} and id=${data.story} and created_by=${actor.member}`
      break
    default:
      return
  }
  if (!own) throw denied()
}
