'use client'
/* eslint-disable @next/next/no-img-element -- Private media uses an authorized redirect and bypasses shared image optimizers. */
import {
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
  useId,
  useSyncExternalStore,
} from 'react'
import { isLocalAddress } from '@/public/preview/share.js'
import { LoaderCircle, LockKeyhole, X, ArrowRight, Flower } from 'lucide-react'
import type { Album, Clip, Photo, Marker } from '@/lib/model'
import type { Action, Result } from '@/lib/actions'

const noLocationChanges = () => () => {}
export function useLocalLinks() {
  return useSyncExternalStore(
    noLocationChanges,
    () => isLocalAddress(location.href),
    () => true,
  )
}

export function LocalLinkNote() {
  const local = useLocalLinks()
  if (!local) return null
  return (
    <small role="note">
      This link works only on this computer. To share with someone else, set up
      an HTTPS address first. See “Optional network setup” in the README.
    </small>
  )
}

// Put the current album in each URL. A second tab can browse another album
// without changing this tab's write target, image requests or ZIP downloads.
export function scoped(path: string) {
  if (typeof window === 'undefined') return path
  const space = new URLSearchParams(window.location.search).get('space')
  if (!space) return path
  return (
    path +
    (path.includes('?') ? '&' : '?') +
    'space=' +
    encodeURIComponent(space)
  )
}
export const preview = (photo: Photo, small = false) =>
  scoped('/api/media/' + (small ? 'thumbnail' : 'preview') + '/' + photo.id)

// A recording must not pick up a second story playing behind the form.
function pauseMedia(except?: HTMLMediaElement) {
  document
    .querySelectorAll<HTMLMediaElement>('audio,video')
    .forEach((other) => {
      if (other !== except && !other.paused) other.pause()
    })
}

// Some players resume a range request against the last redirect destination.
// Reload through the album gate if that one-minute address has expired.
type AudioPosition = { onTime?: (ms: number) => void; startMs?: number }
export function Recording({
  id,
  narrator,
  ...position
}: { id: string; narrator: string } & AudioPosition) {
  return (
    <Playback
      src={scoped('/api/media/voice/' + id)}
      label={'Recording by ' + narrator}
      {...position}
    />
  )
}
export function ClipPlayer({ clip }: { clip: Clip }) {
  return (
    <Playback
      src={scoped('/api/media/clip/' + clip.id)}
      video={clip.mime.startsWith('video/')}
      label={clip.title}
    />
  )
}
function Playback({
  src,
  label,
  video = false,
  onTime,
  startMs = 0,
}: {
  src: string
  label: string
  video?: boolean
} & AudioPosition) {
  const player = useRef<HTMLMediaElement | null>(null)
  const position = useRef(startMs / 1000)
  const firstLoad = useRef(true)
  const ended = useRef(false)
  const [failed, setFailed] = useState(false)
  const Player = video ? 'video' : 'audio'
  return (
    <>
      <Player
        ref={(element) => {
          player.current = element
        }}
        controls
        preload="none"
        playsInline={video}
        aria-label={label}
        onEnded={() => {
          ended.current = true
        }}
        onPlay={(e) => {
          const current = e.currentTarget
          // Replaying a search result should take the listener back to
          // the voice they chose, even if the tape starts with someone else.
          if (ended.current && startMs && current.currentTime < 0.1)
            current.currentTime = startMs / 1000
          ended.current = false
          pauseMedia(current)
        }}
        src={src}
        onTimeUpdate={(event) => {
          if (!event.currentTarget.error) {
            position.current = event.currentTarget.currentTime
            onTime?.(Math.floor(position.current * 1000))
          }
        }}
        onLoadedMetadata={(e) => {
          if (firstLoad.current && startMs)
            e.currentTarget.currentTime = startMs / 1000
          firstLoad.current = false
        }}
        onSeeked={(e) =>
          onTime?.(Math.floor(e.currentTarget.currentTime * 1000))
        }
        onError={() => setFailed(true)}
      />
      {failed && (
        <button
          className="text-action"
          type="button"
          onClick={() => {
            const audio = player.current
            if (!audio) return
            const resume = position.current
            setFailed(false)
            audio.load()
            if (resume > 0) audio.currentTime = resume
            void audio.play().catch(() => setFailed(true))
          }}
        >
          {video ? 'Reload video' : 'Reload recording'}
        </button>
      )}
    </>
  )
}
export const faceName = (album: Album, tag?: Marker) =>
  album.people.find((p) => p.id === tag?.person_id)?.name
export const markersFor = (album: Album, photo: Photo) =>
  album.markers.filter((m) => m.photo_id === photo.id)
export const count = (n: number, single: string, plural = single + 's') =>
  n + ' ' + (n === 1 ? single : plural)
export const formatDate = (s: string) =>
  new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(s))
// Other tabs share this sign-in. Tell them at once when it changes, so private
// recordings do not stay open under an account that has signed out.
const signIns = 'lifestory-sign-in'
export function announceSignIn(signedOut = false) {
  if (typeof BroadcastChannel === 'undefined') return
  const channel = new BroadcastChannel(signIns)
  channel.postMessage(signedOut)
  channel.close()
}
export function onSignInChange(run: (signedOut: boolean) => void) {
  if (typeof BroadcastChannel === 'undefined') return () => {}
  const channel = new BroadcastChannel(signIns)
  channel.onmessage = (e) => run(e.data === true)
  return () => channel.close()
}
export type Save = (data: Action, file?: File | null) => Promise<Result>
export const failure = (e: unknown) =>
  e instanceof Error ? e.message : 'Please try again.'

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, { ...init, cache: 'no-store' })
  } catch {
    throw new Error(
      'Couldn’t reach LifeStory. Check your connection and try again.',
    )
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data)
    throw new Error(
      data?.error ||
        (res.status === 413
          ? 'This file is too large.'
          : 'The album couldn’t be opened. Please try again.'),
    )
  return data as T
}
export function send(data: unknown, file?: File | null) {
  const form = new FormData()
  form.set('data', JSON.stringify(data))
  if (file) form.set('file', file)
  return { method: 'POST', body: form }
}

export function TourSignup({
  home = '/',
  newTab = false,
}: {
  home?: string
  newTab?: boolean
}) {
  return (
    <p className="tour-signup">
      <span>Want to make your own album?</span>{' '}
      <a
        className="text-action"
        href={home + '#join'}
        target={newTab ? '_blank' : undefined}
        aria-label={
          newTab ? 'Start your own album (opens in a new tab)' : undefined
        }
        rel="noopener noreferrer"
      >
        Start your own album
      </a>
    </p>
  )
}

export function Logo() {
  return (
    <span className="brand">
      <svg
        width="38"
        height="38"
        viewBox="0 0 44 44"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        {[0, 45, 90, 135].map((a) => (
          <ellipse
            key={a}
            cx="22"
            cy="22"
            rx="6"
            ry="19"
            transform={'rotate(' + a + ' 22 22)'}
          />
        ))}
      </svg>
      LifeStory
    </span>
  )
}
export function Portrait({
  photo,
  marker,
  small = false,
  scale,
  source,
}: {
  photo: Photo
  marker: Pick<Marker, 'x' | 'y' | 'zoom'>
  small?: boolean
  scale?: number
  source?: string
}) {
  const aspect = photo.width / photo.height
  const zoom = Math.max(
    aspect,
    scale ?? marker.zoom ?? Math.min(9, Math.max(4, 6.85 * aspect)),
  )
  // Keep the crop filled even if a face is very close to an edge.
  const center = (pos: number, span: number) =>
    Math.min(1 - 0.5 / span, Math.max(0.5 / span, pos)) * 100
  const x = center(marker.x, zoom),
    y = center(marker.y, zoom / aspect)
  return (
    <span className="portrait" aria-hidden="true">
      <img
        src={source ?? preview(photo, small)}
        style={{
          width: zoom * 100 + '%',
          maxWidth: 'none',
          left: '50%',
          top: '50%',
          transform: 'translate(-' + x + '%,-' + y + '%)',
        }}
        alt=""
        draggable={false}
      />
    </span>
  )
}
export function Modal({
  children,
  title,
  close,
  wide = false,
}: {
  children: ReactNode
  title: string
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  // Close before React removes the dialog so the browser can restore focus.
  useLayoutEffect(() => {
    const el = ref.current!
    pauseMedia()
    el.showModal()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = old
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-body">
        <div className="dialog-top">
          <h2 id={id}>{title}</h2>
          <button
            type="button"
            className="icon"
            aria-label="Close"
            onClick={close}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Alert({ error }: { error?: string }) {
  return error ? (
    <p role="alert" className="alert">
      {error}
    </p>
  ) : null
}
export function Busy() {
  return (
    <LoaderCircle className="spin" role="status" aria-label="Please wait" />
  )
}
export function useTask() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const working = useRef(false)
  async function run(task: () => Promise<void>) {
    if (working.current) return
    working.current = true
    setError('')
    setBusy(true)
    try {
      await task()
    } catch (e) {
      setError(failure(e))
    } finally {
      working.current = false
      setBusy(false)
    }
  }
  return { error, busy, run, setError }
}

export function Unlock({
  open,
  help,
}: {
  open: () => Promise<void>
  help: ReactNode
}) {
  const { run, busy, error } = useTask()
  return (
    <main className="center-page">
      <div className="gate">
        <Logo />
        <div className="bookplate">
          <span className="eyebrow">
            <LockKeyhole size={15} /> Private album
          </span>
          <h1>Open your album</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const code = new FormData(e.currentTarget).get('code')
              void run(async () => {
                await request('/api/session', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ code }),
                })
                announceSignIn()
                await open()
              })
            }}
          >
            <label>
              Sign-in code
              <input
                name="code"
                type="password"
                required
                maxLength={48}
                autoComplete="one-time-code"
                placeholder="Enter your code"
              />
            </label>
            <Alert error={error} />
            <button className="button primary" disabled={busy}>
              {busy ? (
                <Busy />
              ) : (
                <>
                  Open album <ArrowRight />
                </>
              )}
            </button>
          </form>
          <p className="quiet">
            Joining for the first time? Open your invitation link instead. Save
            the sign-in code you receive for next time.
          </p>
          {process.env.NODE_ENV === 'development' && (
            <small>
              Run <code>node manage.mjs code</code> in the LifeStory folder for
              a five-minute code.
            </small>
          )}
          <Flower aria-hidden="true" className="decoration" />
        </div>
        {help}
      </div>
    </main>
  )
}
