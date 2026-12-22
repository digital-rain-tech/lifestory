// Private recordings waiting on this device. Nothing here talks to the server.
// Audio and its index are always committed in the same transaction, so a part
// is either fully recorded and counted or absent.
export type StopReason =
  | 'closed' // The page went away while recording.
  | 'microphone' // The track ended, stayed muted or the recorder failed.
  | 'storage' // A part could not be written.
  | 'limit'

export type Segment = {
  id: string
  mime: string
  startedAt: number
  parts: number
  bytes: number
  state: 'recording' | 'complete' | 'interrupted'
  reason: StopReason | null
  // How far a check of the stored parts has played, never elapsed time.
  verifiedMs: number
  // False until the end of the stored parts has been checked.
  checked: boolean
  // Time the clock counted that the audio does not contain.
  missingMs: number
}
export type Visit = {
  version: 1
  id: string
  // Album and signed-in member, using server IDs. Never a display name.
  album: string
  actor: string
  createdAt: number
  segments: Segment[]
}
export type Keeper = Pick<Visit, 'album' | 'actor'>
type Part = { visit: string; segment: string; seq: number; data: ArrayBuffer }

export const keeperOf = (album: {
  id: string
  access: { member: string | null }
}): Keeper => ({ album: album.id, actor: album.access.member ?? 'owner' })

const name = 'lifestory-visits'
const result = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })

let opening: Promise<IDBDatabase> | null = null
function database() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(name, 1)
    r.onupgradeneeded = () => {
      r.result
        .createObjectStore('visits', { keyPath: 'id' })
        .createIndex('actor', 'actor')
      r.result.createObjectStore('parts', {
        keyPath: ['visit', 'segment', 'seq'],
      })
    }
    r.onsuccess = () => {
      const db = r.result
      const reopen = () => {
        opening = null
      }
      db.onversionchange = () => {
        db.close()
        reopen()
      }
      db.onclose = reopen
      resolve(db)
    }
    r.onerror = () => reject(r.error)
    r.onblocked = () => reject(new Error('Storage is busy.'))
  }).catch((e) => {
    opening = null
    throw e
  })
  return opening
}

// Resolves only after the transaction commits. A request that succeeded in a
// transaction that later aborts (for example, no space left) is not a save.
async function transact<T>(
  mode: IDBTransactionMode,
  work: (visits: IDBObjectStore, parts: IDBObjectStore) => Promise<T>,
) {
  const db = await database()
  const tx = db.transaction(['visits', 'parts'], mode, {
    durability: mode === 'readwrite' ? 'strict' : 'default',
  })
  const committed = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () =>
      reject(tx.error ?? new Error('The recording could not be saved.'))
  })
  committed.catch(() => {})
  try {
    const value = await work(tx.objectStore('visits'), tx.objectStore('parts'))
    await committed
    return value
  } catch (e) {
    try {
      tx.abort()
    } catch {}
    throw e
  }
}

export async function storeReady() {
  try {
    // Without locks another tab could mistake a live recording for a lost one.
    if (typeof indexedDB === 'undefined' || !navigator.locks) return false
    await transact('readonly', async (visits) => result(visits.count()))
    return true
  } catch {
    return false
  }
}

async function store(visits: IDBObjectStore, visit: Visit) {
  if (visit.segments.length) await result(visits.put(visit))
  else await result(visits.delete(visit.id))
}
async function owned(visits: IDBObjectStore, keeper: Keeper, id: string) {
  const visit = (await result(visits.get(id))) as Visit | undefined
  if (
    !visit ||
    visit.version !== 1 ||
    visit.album !== keeper.album ||
    visit.actor !== keeper.actor
  )
    throw new Error('This recording isn’t available here.')
  return visit
}

export async function beginSegment(
  keeper: Keeper,
  mime: string,
  visitId: string,
  resume: boolean,
) {
  const segment: Segment = {
    id: crypto.randomUUID(),
    mime,
    startedAt: Date.now(),
    parts: 0,
    bytes: 0,
    state: 'recording',
    reason: null,
    verifiedMs: 0,
    checked: false,
    missingMs: 0,
  }
  return transact('readwrite', async (visits) => {
    const visit: Visit = resume
      ? await owned(visits, keeper, visitId)
      : {
          version: 1,
          id: visitId,
          ...keeper,
          createdAt: segment.startedAt,
          segments: [],
        }
    visit.segments.push(segment)
    await result(visits.put(visit))
    return segment.id
  })
}

export const appendPart = (
  keeper: Keeper,
  visitId: string,
  segmentId: string,
  seq: number,
  data: ArrayBuffer,
) =>
  transact('readwrite', async (visits, parts) => {
    const visit = await owned(visits, keeper, visitId)
    const segment = visit.segments.find((s) => s.id === segmentId)
    if (segment?.state !== 'recording' || segment.parts !== seq)
      throw new Error('A part of this recording is out of order.')
    // add() refuses to replace an existing part.
    const part: Part = { visit: visitId, segment: segmentId, seq, data }
    await result(parts.add(part))
    segment.parts++
    segment.bytes += data.byteLength
    await result(visits.put(visit))
  })

export const updateSegment = (
  keeper: Keeper,
  visitId: string,
  segmentId: string,
  change: Partial<
    Pick<Segment, 'state' | 'reason' | 'verifiedMs' | 'missingMs' | 'checked'>
  >,
) =>
  transact('readwrite', async (visits) => {
    const visit = await owned(visits, keeper, visitId)
    const segment = visit.segments.find((s) => s.id === segmentId)
    if (!segment) throw new Error('This recording isn’t available here.')
    Object.assign(segment, change)
    // A part that never received any sound leaves nothing to recover.
    if (segment.state !== 'recording' && !segment.parts)
      visit.segments = visit.segments.filter((s) => s !== segment)
    await store(visits, visit)
  })

export async function readSegment(
  keeper: Keeper,
  visitId: string,
  segmentId: string,
) {
  const { segment, parts } = await transact(
    'readonly',
    async (visits, store) => {
      const visit = await owned(visits, keeper, visitId)
      const segment = visit.segments.find((s) => s.id === segmentId)
      if (!segment) throw new Error('This recording isn’t available here.')
      const parts = (await result(
        store.getAll(
          IDBKeyRange.bound(
            [visitId, segmentId, 0],
            [visitId, segmentId, Infinity],
          ),
        ),
      )) as Part[]
      return { segment, parts }
    },
  )
  // Later parts depend on earlier ones. Use only an unbroken run from the start.
  const gap = parts.findIndex((p, i) => p.seq !== i)
  const run = gap < 0 ? parts : parts.slice(0, gap)
  return new Blob(
    run.map((p) => p.data),
    { type: segment.mime },
  )
}

const lockName = (id: string) => 'lifestory-visit-' + id
// Held while recording, so a second tab leaves the live visit alone. The
// browser releases it if the page is closed or killed.
export function holdVisit(id: string) {
  return new Promise<() => Promise<void>>((resolve, reject) => {
    const held = navigator.locks
      .request(lockName(id), { ifAvailable: true }, (lock) => {
        if (!lock) throw new Error('This visit is recording in another tab.')
        return new Promise<void>((done) => {
          // Settles once the lock is really free, so a list read next is right.
          resolve(async () => {
            done()
            await held
          })
        })
      })
      .then(() => {})
    held.catch(reject)
  })
}
async function liveVisits() {
  const locks = await navigator.locks.query()
  return new Set(locks.held?.map((l) => l.name))
}

const unfinished = (v: Visit) => v.segments.some((s) => s.state === 'recording')
function interrupt(visit: Visit) {
  for (const s of visit.segments)
    if (s.state === 'recording') {
      s.state = 'interrupted'
      s.reason = 'closed'
    }
  visit.segments = visit.segments.filter((s) => s.parts)
}

// Everything this member left on this device, newest first, for one album.
export async function listVisits(keeper: Keeper) {
  const live = await liveVisits()
  const found = await transact(
    'readonly',
    async (visits) =>
      (await result(visits.index('actor').getAll(keeper.actor))) as Visit[],
  )
  const mine: (Visit & { live: boolean })[] = []
  for (let visit of found) {
    if (visit.version !== 1 || visit.album !== keeper.album) continue
    let active = live.has(lockName(visit.id))
    if (!active && unfinished(visit)) {
      // Take the recorder's own lock, then read again. The first read and the
      // list of locks may both be out of date by now.
      const release = await holdVisit(visit.id).catch(() => null)
      if (!release) active = true
      else
        try {
          visit = await transact('readwrite', async (visits) => {
            const current = await owned(visits, keeper, visit.id)
            interrupt(current)
            await store(visits, current)
            return current
          })
        } catch {
          // A full disk can refuse this update. The audio is still readable.
          interrupt(visit)
        } finally {
          await release()
        }
    }
    if (visit.segments.length) mine.push({ ...visit, live: active })
  }
  return mine.sort((a, b) => b.createdAt - a.createdAt)
}

// Sign-out covers every album this person can open in this browser.
export const visitsBy = (actor: string) =>
  transact('readonly', async (visits) =>
    ((await result(visits.index('actor').getAll(actor))) as Visit[]).filter(
      (v) => v.segments.some((s) => s.parts),
    ),
  )

// Deletes only what the person was looking at when they confirmed.
export async function discardVisit(seen: Visit) {
  const release = await holdVisit(seen.id).catch(() => {
    throw new Error('Stop this recording before deleting it.')
  })
  try {
    await transact('readwrite', async (visits, parts) => {
      const visit = await owned(visits, seen, seen.id)
      const known = new Map(seen.segments.map((s) => [s.id, s.parts]))
      if (visit.segments.some((s) => known.get(s.id) !== s.parts))
        throw new Error(
          'More was recorded after you chose Delete. Check it, then try again.',
        )
      await result(parts.delete(IDBKeyRange.bound([seen.id], [seen.id, []])))
      await result(visits.delete(seen.id))
    })
  } finally {
    await release()
  }
}
