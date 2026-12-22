'use client'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Download, Mic, Play, Square, Trash2 } from 'lucide-react'
import {
  discardVisit,
  listVisits,
  readSegment,
  updateSegment,
  visitsBy,
  type Keeper,
  type Segment,
  type Visit,
} from '@/lib/visit-drafts'
import {
  bitsPerSecond,
  startVisit,
  visitLimitMs,
  worthReporting,
  type Progress,
  type VisitSession,
} from '@/lib/visit-recorder'
import type { Album } from '@/lib/model'
import { Alert, announceSignIn, Busy, count, useTask } from './common'

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
export const gap = (ms: number) =>
  'About ' + count(Math.round(ms / 1000), 'second') + ' may be missing.'

// An open tab can be up to a minute behind when access ends, so ask before
// opening private audio. If the server can't be reached, someone offline can
// still save their own recording.
async function confirmAccess({ album, actor }: Keeper) {
  const response = await fetch('/api/album?space=' + album, {
    headers: { 'x-album-actor': album + '/' + actor },
    cache: 'no-store',
  }).catch(() => null)
  if (!response || ![401, 403, 409].includes(response.status)) return
  announceSignIn()
  throw new Error('Your access changed. Sign in again to use this recording.')
}

function explain(s: Segment) {
  switch (s.reason) {
    case 'closed':
      return 'Recording stopped before it was finished.'
    case 'microphone':
      return 'Recording stopped when the microphone was interrupted.'
    case 'storage':
      return 'Recording stopped because this device couldn’t save more audio.'
    case 'limit':
      return 'Recording reached the two-hour limit.'
    default:
      return ''
  }
}

// One private visit. Each part stays separate, so a gap is always visible.
export function SavedVisit({
  visit,
  title,
  changed,
  listen,
  resume,
  disabled = false,
}: {
  visit: Visit & { live?: boolean }
  title?: string
  changed: () => void
  listen?: (file: File, missingMs: number) => void
  resume?: () => void
  disabled?: boolean
}) {
  // What the person was looking at when they chose Delete.
  const [confirm, ask] = useState<Visit | null>(null)
  const { busy, error, run } = useTask()
  const shown = useRef(true)
  useEffect(() => {
    shown.current = true
    return () => {
      shown.current = false
    }
  }, [])
  const locked = busy || disabled
  const day = new Date(visit.createdAt)
  const label = day.toLocaleString('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
  const open = async (segment: Segment, name: string) => {
    const { playableCopy } = await import('@/lib/visit-audio')
    return playableCopy(await readSegment(visit, visit.id, segment.id), name)
  }
  const download = (segment: Segment, i: number) =>
    run(async () => {
      const name =
        'Private visit ' + day.toLocaleDateString('en-CA') + ' part ' + (i + 1)
      await confirmAccess(visit)
      const file = await open(segment, name).then(
        (made) => made.file,
        // Still hand over the stored bytes. Another player may open them.
        async () => {
          const { extension } = await import('@/lib/visit-audio')
          const raw = await readSegment(visit, visit.id, segment.id)
          return new File([raw], name + '.' + extension(segment.mime))
        },
      )
      // Access may have ended while the copy was being made.
      if (!shown.current) return
      const url = URL.createObjectURL(file)
      const a = document.createElement('a')
      a.href = url
      a.download = file.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    })
  return (
    <section className="saved-visit" aria-label={'Private visit, ' + label}>
      <b>{label}</b>
      {title && <small>{title}</small>}
      {visit.live ? (
        <p>Still recording or saving. Check your other tabs.</p>
      ) : (
        <>
          <ul>
            {visit.segments.map((s, i) => (
              <li key={s.id}>
                <p>
                  {visit.segments.length > 1 && <b>Part {i + 1}. </b>}
                  {explain(s)}{' '}
                  {s.verifiedMs
                    ? 'Playable to ' + clock(s.verifiedMs) + '.'
                    : s.checked
                      ? 'No playable audio found.'
                      : 'Not checked yet.'}{' '}
                  {s.missingMs > 0 && gap(s.missingMs)}
                </p>
                <div className="visit-actions">
                  {listen && (
                    <button
                      type="button"
                      className="button"
                      disabled={locked}
                      onClick={() =>
                        void run(async () => {
                          await confirmAccess(visit)
                          const { file } = await open(s, 'story')
                          if (shown.current) listen(file, s.missingMs)
                        })
                      }
                    >
                      <Play />
                      Listen and choose a part
                    </button>
                  )}
                  <button
                    type="button"
                    className="text-action"
                    disabled={locked}
                    onClick={() => void download(s, i)}
                  >
                    <Download />
                    Save a copy
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {confirm ? (
            <div className="visit-actions" role="group" aria-label="Delete">
              <p>
                Delete this recording from this device? Stories you’ve shared
                stay in the album. You can’t undo this.
              </p>
              <button
                type="button"
                className="button red"
                disabled={locked}
                onClick={() =>
                  void run(async () => {
                    await confirmAccess(visit)
                    await discardVisit(confirm).finally(() => {
                      ask(null)
                      changed()
                    })
                  })
                }
              >
                Delete recording
              </button>
              <button
                type="button"
                className="button"
                disabled={locked}
                onClick={() => ask(null)}
              >
                Keep recording
              </button>
            </div>
          ) : (
            <div className="visit-actions">
              {resume && (
                <button
                  type="button"
                  className="text-action"
                  disabled={locked}
                  onClick={resume}
                >
                  <Mic />
                  Continue in a new part
                </button>
              )}
              <button
                type="button"
                className="text-action"
                disabled={locked}
                onClick={() => ask(visit)}
              >
                <Trash2 />
                Delete
              </button>
            </div>
          )}
        </>
      )}
      <Alert error={error} />
      {busy && <Busy />}
    </section>
  )
}

export function VisitRecorder({
  keeper,
  listen,
  onLive,
  children,
}: {
  keeper: Keeper
  listen: (file: File, missingMs: number) => void
  onLive: (live: boolean) => void
  children: ReactNode
}) {
  const { album, actor } = keeper
  const [visits, setVisits] = useState<(Visit & { live: boolean })[]>([])
  const [progress, setProgress] = useState<Progress | null>(null)
  // Lead with what was just recorded. Otherwise lead with recording.
  const [justStopped, setJustStopped] = useState(false)
  const [room, setRoom] = useState(Infinity)
  const session = useRef<VisitSession | null>(null)
  const starting = useRef<AbortController | null>(null)
  const active = useRef(true)
  const { busy, error, run, setError } = useTask()

  const load = useCallback(async () => {
    const mine = { album, actor }
    const found = await listVisits(mine)
    if (!active.current) return
    setVisits(found)
    // After a forced close, check how much of the last part really plays.
    for (const visit of found) {
      if (visit.live) continue
      for (const s of visit.segments.filter((s) => !s.checked)) {
        const { checkAudio } = await import('@/lib/visit-audio')
        const found = await checkAudio(await readSegment(mine, visit.id, s.id))
        const change = found
          ? {
              checked: true,
              verifiedMs: found.endMs,
              missingMs: Math.max(worthReporting(found.skippedMs), s.missingMs),
            }
          : { checked: true }
        // Try a failed check again next time. A full disk must not hide audio.
        if (found)
          await updateSegment(mine, visit.id, s.id, change).catch(() => {})
        if (!active.current) return
        setVisits((all) =>
          all.map((v) => ({
            ...v,
            segments: v.segments.map((x) =>
              x.id === s.id ? { ...x, ...change } : x,
            ),
          })),
        )
      }
    }
  }, [album, actor])
  const refresh = useCallback(
    () =>
      void load().catch(() => {
        if (active.current)
          setError('Couldn’t read the recordings on this device.')
      }),
    [load, setError],
  )

  useEffect(() => {
    active.current = true
    const first = window.setTimeout(refresh, 0)
    void navigator.storage
      ?.estimate?.()
      .then(({ quota = Infinity, usage = 0 }) => {
        if (active.current)
          setRoom(Math.floor((quota - usage) / ((bitsPerSecond / 8) * 60)))
      })
      .catch(() => {})
    return () => {
      active.current = false
      clearTimeout(first)
      starting.current?.abort()
      // The recorder still saves its last part after this screen is gone.
      void session.current?.stop('closed')
      session.current = null
    }
  }, [refresh])

  // Another tab, or a panel just closed here, may still be saving a visit.
  const elsewhere = !progress && visits.some((v) => v.live)
  useEffect(() => {
    if (!elsewhere) return
    const timer = window.setInterval(refresh, 2000)
    return () => clearInterval(timer)
  }, [elsewhere, refresh])

  const live = progress !== null
  useEffect(() => {
    onLive(live)
    if (!live) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      onLive(false)
    }
  }, [live, onLive])

  const record = (visitId?: string) =>
    run(async () => {
      if (visitId) await confirmAccess({ album, actor })
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      } catch {
        throw new Error(
          'Couldn’t start the microphone. Allow access in your browser or choose a recording.',
        )
      }
      if (!active.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const controller = new AbortController()
      starting.current = controller
      const started = await startVisit(
        { album, actor },
        stream,
        (p) => {
          if (!active.current) return
          if (p.state === 'stopped') {
            session.current = null
            setProgress(null)
            setJustStopped(true)
            if (!p.saved || p.reason === 'storage')
              setError(
                p.reason === 'storage'
                  ? p.saved
                    ? 'This device couldn’t save more audio. What was saved before that is below.'
                    : 'This device couldn’t save the recording. Free up space or use your phone’s recorder.'
                  : 'No audio was saved. Check the microphone and try again.',
              )
            refresh()
          } else setProgress(p)
        },
        { visitId, signal: controller.signal },
      ).catch(() => {
        throw new Error(
          'Couldn’t start a recording that can be saved here. Use your phone’s recorder, then choose the file.',
        )
      })
      if (!active.current) {
        void started.stop('closed')
        return
      }
      session.current = started
      // Ask the browser to keep this data when it runs low on space.
      void navigator.storage?.persist?.().catch(() => {})
    })

  if (progress)
    return (
      <div className="record-panel">
        <span className="timer" role="timer">
          Recording {clock(progress.elapsedMs)}
        </span>
        <p className="visit-saved">
          {progress.verifiedMs
            ? 'Saved on this device. Playable to ' +
              clock(progress.verifiedMs) +
              '.'
            : 'Nothing saved yet.'}{' '}
          {progress.missingMs > 0 && gap(progress.missingMs)}
        </p>
        <button
          type="button"
          className="button red"
          disabled={progress.state === 'stopping'}
          onClick={() => void session.current?.stop()}
        >
          {progress.state === 'stopping' ? (
            <Busy />
          ) : (
            <Square fill="currentColor" />
          )}
          Stop recording
        </button>
        <small>
          Only on this device. Not backed up. Keep this page open and the screen
          on.
        </small>
      </div>
    )
  const saved = visits.length > 0 && (
    <div className="saved-visits">
      <h3>Private recordings on this device</h3>
      <small>
        Nobody else in the album can hear these. Your browser may clear them to
        free up space, so save a copy of anything you want to keep.
      </small>
      {visits.map((v) => (
        <SavedVisit
          key={v.id}
          visit={v}
          listen={listen}
          resume={() => void record(v.id)}
          changed={refresh}
          disabled={busy}
        />
      ))}
    </div>
  )
  return (
    <>
      {justStopped && saved}
      <div className="record-panel">
        <p>Ask before recording.</p>
        <button
          type="button"
          className="button primary"
          disabled={busy}
          onClick={() => void record()}
        >
          {busy ? <Busy /> : <Mic />}
          Start recording
        </button>
        <small>
          Up to {visitLimitMs / 3600000} hours. Saved only on this device until
          you choose a part to share. Locking the screen, a call or switching
          apps can stop it. For a long visit, your phone’s own recorder is
          safer. Choose the file here afterwards.
        </small>
        {room < visitLimitMs / 60000 && (
          <p role="status">
            This device has room for about {count(Math.max(0, room), 'minute')}.
          </p>
        )}
        {children}
      </div>
      <Alert error={error} />
      {!justStopped && saved}
    </>
  )
}

// Shown before signing out. Keeping is the default and nothing is deleted
// without a separate confirmation.
export function LeavingVisits({
  album,
  onCount,
}: {
  album: Album
  onCount: (n: number) => void
}) {
  const [visits, setVisits] = useState<Visit[]>([])
  const actor = album.access.member ?? 'owner'
  const load = useCallback(
    () =>
      void visitsBy(actor)
        .then((found) => {
          setVisits(found)
          onCount(found.length)
        })
        .catch(() => {}),
    [actor, onCount],
  )
  useEffect(() => load(), [load])
  if (!visits.length) return null
  return (
    <div className="saved-visits">
      <h3>Private recordings on this device</h3>
      <p>
        If you sign out, these stay in this browser, hidden until you sign in
        here again. If your access ends, you can’t open them in LifeStory. On a
        shared device, someone with technical skills could still copy them. Save
        a copy or delete them first if that matters.
      </p>
      {visits.map((v) => (
        <SavedVisit
          key={v.id}
          visit={v}
          title={album.spaces.find((s) => s.id === v.album)?.title}
          changed={load}
        />
      ))}
    </div>
  )
}
