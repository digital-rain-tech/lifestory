'use client'
import {
  useEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
  useSyncExternalStore,
} from 'react'
import { Check, LockKeyhole, Plus, Play, X } from 'lucide-react'
import { familyIndex, type Tour } from '@/lib/family'
import FamilyTree from './tree'
import { TourView } from './tour'
import Chapters from './chapters'
import { editor } from '@/lib/model'
import type { Album } from '@/lib/model'
import type { Result } from '@/lib/actions'
import {
  Logo,
  Unlock,
  Busy,
  request,
  type Save,
  send,
  failure,
  scoped,
  announceSignIn,
  onSignInChange,
} from './common'
import Panels, { type Panel } from './forms'
import { Collection, PhotoView, PersonView } from './album'
import { AboutButton } from './about'

function subscribe(fn: () => void) {
  const navigate = () => {
    fn()
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  window.addEventListener('hashchange', navigate)
  return () => window.removeEventListener('hashchange', navigate)
}
const hash = () => location.hash.slice(1)
const server = () => ''
export default function Library({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(signedIn)
  const [album, setAlbum] = useState<Album | null>(null)
  const [tour, setTour] = useState<Tour | null>(null)
  const index = useMemo(() => (album ? familyIndex(album) : new Map()), [album])
  const [panel, show] = useState<Panel | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const last = useRef(0)
  const active = useRef('')
  const route = useSyncExternalStore(subscribe, hash, server)
  const [view, id] = route.split('/')
  const managed = album && editor(album.access.authority)
  const work = album?.kind === 'workplace'
  const visitingTree = !work && (view === 'tree' || view === 'tour')
  const screen =
    (!managed && !visitingTree) ||
    (!view &&
      !work &&
      !album?.photos.length &&
      album?.stories.some((s) => s.voice)) ||
    view === 'roles' ||
    (work && ['', 'tree', 'tour'].includes(view))
      ? 'roles'
      : view === 'people' || view === 'person'
        ? 'people'
        : view === 'tree' || view === 'tour'
          ? 'tree'
          : view === 'stories'
            ? 'stories'
            : 'photos'
  const workplaceHome = work && screen === 'roles'
  const notify = useCallback((s: string) => setMessage(s), [])
  const refresh = useCallback(async () => {
    const stamp = ++last.current
    try {
      const data = await request<Album>(scoped('/api/album'))
      if (stamp === last.current) {
        const key = data.id + '/' + (data.access.member ?? 'owner')
        if (active.current && active.current !== key) {
          show(null)
          setTour(null)
          setMessage('')
        }
        active.current = key
        setAlbum(data)
        setError('')
      }
    } catch (e) {
      if (stamp !== last.current) return
      if (failure(e).startsWith('Unlock your album')) {
        active.current = ''
        setAlbum(null)
        setTour(null)
        setOpen(false)
        show(null)
      } else {
        if (failure(e).startsWith('You don’t have access')) {
          active.current = ''
          setAlbum(null)
          setTour(null)
          show(null)
        }
        setError(failure(e))
      }
    }
  }, [])
  useEffect(() => {
    if (!open) return
    const update = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const initial = window.setTimeout(refresh, 0)
    const recheck = window.setInterval(update, 60000)
    document.addEventListener('visibilitychange', update)
    const unsubscribe = onSignInChange((signedOut) => {
      // Hide everything now. The check that follows may be slow or fail.
      if (signedOut) {
        active.current = ''
        setAlbum(null)
        setTour(null)
        show(null)
      }
      void refresh()
    })
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(recheck)
      document.removeEventListener('visibilitychange', update)
      unsubscribe()
    }
  }, [open, refresh])
  useEffect(() => {
    if (!message) return
    const timeout = window.setTimeout(() => setMessage(''), 3600)
    return () => clearTimeout(timeout)
  }, [message])
  const save: Save = async (data, file) => {
    if (!album) throw new Error('Reopen the album.')
    const headers = {
      'x-album-actor': album.id + '/' + (album.access.member ?? 'owner'),
    }
    const result = await request<Result>(scoped('/api/album'), {
      ...send(data, file),
      headers,
    })
    if (data.type === 'delete') setTour(null)
    await refresh()
    return result
  }
  async function signOut() {
    await request('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ signOut: true }),
    })
    announceSignIn(true)
    last.current++
    setAlbum(null)
    setTour(null)
    show(null)
    setOpen(false)
    setError('')
    setMessage('')
    history.replaceState(null, '', '/album')
  }
  if (!open)
    return (
      <Unlock
        help={<AboutButton />}
        open={async () => {
          setOpen(true)
        }}
      />
    )
  if (!album)
    return (
      <main className="center-page">
        <div className="gate">
          <Logo />
          {error ? (
            <div className="stack">
              <p role="alert">{error}</p>
              <a className="text-action" href="/album">
                Go to my album
              </a>
              <button className="button" onClick={() => refresh()}>
                Try again
              </button>
            </div>
          ) : (
            <Busy />
          )}
        </div>
      </main>
    )
  const selected =
    (view === 'photo' || (!view && !work)) &&
    (view ? album.photos.find((p) => p.id === id) : album.photos[0])
  const person = view === 'person' && album.people.find((p) => p.id === id)
  const props = { show, album }
  if (view === 'tour' && tour)
    return (
      <TourView album={album} index={index} tour={tour} setTour={setTour} />
    )
  return (
    <>
      <header className={'mast' + (managed ? '' : ' guest-mast')}>
        <div className="wrap mast-row">
          <a href="#" aria-label="LifeStory home" className="brand-link">
            <Logo />
          </a>
          <nav aria-label={work ? 'Workplace album' : 'Family album'}>
            {(!managed
              ? []
              : work
                ? ['roles', 'photos', 'people', 'stories']
                : ['photos', 'people', 'tree', 'stories']
            ).map((n) => (
              <a
                key={n}
                aria-current={n === screen ? 'page' : undefined}
                href={'#' + n}
              >
                {n === 'tree'
                  ? 'Family tree'
                  : n === 'roles'
                    ? 'Farewell'
                    : n[0].toUpperCase() + n.slice(1)}
              </a>
            ))}
          </nav>
          <div className="controls">
            <AboutButton
              audience={{ kind: album.kind, role: album.access.authority }}
              compact={Boolean(managed && !workplaceHome)}
            />
            {managed && !workplaceHome && (
              <button
                className="button add"
                onClick={() => show({ type: 'new' })}
              >
                <Plus />
                Add photo
              </button>
            )}
            <button
              className="icon settings"
              title="Private album settings"
              aria-label="Private album settings"
              onClick={() => show({ type: 'settings' })}
            >
              <LockKeyhole />
            </button>
          </div>
        </div>
      </header>
      {!workplaceHome && (
        <div className="space-row wrap">
          <button
            className="text-action"
            onClick={() => show({ type: 'settings' })}
          >
            <LockKeyhole />
            {album.title}
            <span>
              {album.access.authority === 'owner'
                ? 'My albums'
                : album.access.authority}
            </span>
          </button>
          {managed || visitingTree ? (
            <a className="text-action" href="#roles">
              {work ? 'View farewell' : 'Browse by year'}
            </a>
          ) : (
            !work &&
            index.size > 0 && (
              <a className="text-action" href="#tree">
                Family tree
              </a>
            )
          )}
        </div>
      )}
      {tour && (
        <div className="resume-tour">
          <a
            className="text-action"
            href="#tour"
            onClick={() => setTour({ ...tour, playing: true })}
          >
            <Play />
            Resume tour · {tour.at + 1} of {tour.stops.length}
          </a>
          <button
            className="icon"
            aria-label="End tour"
            onClick={() => setTour(null)}
          >
            <X />
          </button>
        </div>
      )}
      {error && (
        <div className="wrap alert" role="alert">
          {error}{' '}
          <button className="text-action" onClick={() => refresh()}>
            Try again
          </button>
        </div>
      )}
      {screen === 'roles' ? (
        <Chapters
          {...props}
          id={view === 'roles' ? id : undefined}
          play={setTour}
        />
      ) : selected ? (
        <PhotoView {...props} key={selected.id} photo={selected} />
      ) : person ? (
        <PersonView {...props} person={person} />
      ) : screen === 'tree' ? (
        <FamilyTree
          key={album.id + '/' + (id ?? '')}
          {...props}
          id={id}
          index={index}
          save={save}
          notify={notify}
          tour={tour}
          setTour={setTour}
        />
      ) : (
        <Collection {...props} key={screen} screen={screen} />
      )}
      {panel && (
        <Panels
          key={panel.type}
          panel={panel}
          {...props}
          save={save}
          notify={notify}
          signOut={signOut}
        />
      )}
      {message && (
        <div className="notice" role="status">
          <Check />
          {message}
        </div>
      )}
    </>
  )
}
