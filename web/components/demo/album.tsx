'use client'
import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Film,
  GitFork,
  Info,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Search,
  Volume2,
  VolumeX,
} from 'lucide-react'
import {
  ageIn,
  closestPortrait,
  cover,
  dateOf,
  ids,
  kin,
  memories,
  pages,
  people,
  places,
  sounds,
  type Page,
  type PersonID,
} from '@/lib/ah-ling'
import { notes } from '@/lib/voice-notes'
import { Logo, Modal, count, TourSignup } from '../common'
import { PortraitRing } from '../portrait-ring'
import { file, Portrait, Print, Strip, Together } from './photos'
import { AboutAlbum, Directory, Places, ThroughYears } from './browse'
import { useGuide } from './guide'

type State = { view: 'cover' | 'story' | 'tree'; page: Page; id: PersonID }
type Panel =
  | 'find'
  | 'relatives'
  | 'places'
  | 'about'
  | 'film'
  | 'print'
  | 'years'
  | 'sound'
  | 'finish'
const initial: State = { view: 'cover', page: cover, id: 'ling' }
const tree = (id: PersonID, page: Page): State => ({
  view: 'tree',
  page: closestPortrait(id, page) ?? page,
  id,
})
const story = (page: Page): State => ({ view: 'story', page, id: 'ling' })
function parse(): State {
  const [view, item, near] = location.hash.slice(1).split('/')
  if (view === 'tree' && ids.includes(item as PersonID))
    return tree(item as PersonID, pages.find((p) => p.id === near) ?? cover)
  const page = pages.find((p) => p.id === item)
  return view === 'story' && page ? story(page) : initial
}
const linkTo = (s: State) =>
  s.view === 'cover'
    ? '#cover'
    : s.view === 'story'
      ? '#story/' + s.page.id
      : '#tree/' + s.id + '/' + s.page.id
const moveTop = () => window.scrollTo({ top: 0, behavior: 'instant' })

export default function AhLing({ home = '/' }: { home?: string }) {
  const [state, change] = useState<State>(initial)
  const [panel, setPanel] = useState<Panel>()
  const { view, page, id } = state
  const isTree = view === 'tree'
  const isCover = view === 'cover'
  const index = pages.indexOf(page)
  const last = index === pages.length - 1
  const entries = memories(id)
  const focus = kin.get(id)!
  const person = people[id]
  const guide = useGuide((p, replace) => navigate(story(p), replace))
  const { pause, playing, bookmark, finished } = guide
  const here = bookmark === page && view === 'story'
  const speaker = page.sound ? sounds[page.sound] : undefined
  const note = notes[page.id]
  const active = entries.includes(page)
  const cassette =
    here && note.quote !== undefined ? guide.time - note.quote : -1
  const quotation =
    cassette < 0
      ? undefined
      : page.id === 'toronto'
        ? sounds.ling.en
        : cassette < 2.33 || page.id === 'window'
          ? 'Morning, Ah Ling. It’s Dad.'
          : cassette < 5.57
            ? 'You asked if the shop clock still runs seven minutes fast.'
            : cassette < 7.83
              ? 'It does. I haven’t fixed it.'
              : 'I’ll let you do it when you come home.'
  const tag = person.kin + ' · ' + person.term

  function navigate(next: State, replace = false) {
    setPanel(undefined)
    change(next)
    const dest = linkTo(next)
    if (location.hash !== dest) {
      if (replace) history.replaceState(null, '', dest)
      else history.pushState(null, '', dest)
    }
    if (!replace || window.scrollY > 0) moveTop()
  }
  function go(next: State) {
    pause()
    navigate(next)
  }
  function see(id: PersonID, page: Page) {
    go(tree(id, page))
  }
  function read(p: Page) {
    go(story(p))
  }
  function show(panel: Panel) {
    pause()
    setPanel(panel)
  }
  function close() {
    setPanel(undefined)
  }
  function step(delta: number) {
    const source = isTree ? entries : pages
    const next = source[source.indexOf(page) + delta]
    if (next) go(isTree ? tree(id, next) : story(next))
  }
  function resume() {
    guide.start(bookmark ?? pages[0], !!bookmark)
  }
  useEffect(() => {
    function restore() {
      pause()
      close()
      change(parse())
      moveTop()
    }
    window.addEventListener('hashchange', restore)
    const t = window.setTimeout(() => {
      if (location.hash) restore()
    }, 0)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('hashchange', restore)
    }
    // Restore on external navigation only. pause() always uses the same audio ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (
        panel ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.defaultPrevented
      )
        return
      if (event.key === 'ArrowLeft' && !isCover) step(-1)
      if (event.key === 'ArrowRight') {
        if (isCover) read(pages[0])
        else step(1)
      }
      if (event.key === ' ' && event.target === document.body) {
        event.preventDefault()
        if (playing) pause()
        else if (view === 'story') guide.start(page, here)
        else resume()
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  })
  const more = () => {
    if (page.sound || page.film)
      return (
        <div className="ls-extras">
          {speaker && (
            <button onClick={() => show('sound')}>
              <AudioLines />
              {speaker.label}
            </button>
          )}
          {page.film && (
            <button onClick={() => show('film')}>
              <Film />
              Watch film
            </button>
          )}
        </div>
      )
  }
  const playLabel =
    finished && last
      ? 'Replay tour'
      : here
        ? 'Resume tour'
        : index === 0
          ? 'Play tour'
          : 'Play from here'

  return (
    <div className="ls-album">
      <audio
        hidden
        preload="none"
        src={file('notes.mp3')}
        {...guide.audio}
        onEnded={() => {
          guide.audio.onEnded()
          setPanel('finish')
        }}
      />
      <header className="ls-head">
        {home ? (
          <a href={home} aria-label="LifeStory home">
            <Logo />
          </a>
        ) : (
          <Logo />
        )}
        <nav aria-label="Fictional album">
          <button
            aria-current={!isTree ? 'page' : undefined}
            onClick={() => go(initial)}
          >
            <BookOpen />
            The story
          </button>
          <button
            aria-current={isTree ? 'page' : undefined}
            onClick={() => see(isTree ? id : 'ling', page)}
          >
            <GitFork />
            Family tree
          </button>
          <button onClick={() => show('places')}>
            <MapPin />
            Places
          </button>
        </nav>
        {home && (
          <a className="ls-join" href={home + '#join'}>
            Start your own album <ArrowRight />
          </a>
        )}
      </header>
      {bookmark && !here && !isCover && (
        <div className="ls-resume">
          <button onClick={resume}>
            <Play />
            Resume tour · {pages.indexOf(bookmark) + 1} of {pages.length}
          </button>
        </div>
      )}
      <main>
        {!isTree ? (
          <section
            className={'ls-spread ' + (isCover ? 'ls-cover' : 'ls-reading')}
            aria-label="Seven Minutes Fast"
          >
            <div className="ls-photo-page" key={page.id}>
              <Print page={page} see={see} open={() => show('print')} />
            </div>
            {isCover ? (
              <div className="ls-intro">
                <div className="ls-overline">
                  <span className="ls-stamp" lang="zh-Hant">
                    劉家
                  </span>{' '}
                  Ah Ling’s family album
                </div>
                <h1>
                  Seven minutes
                  <br />
                  <em>fast.</em>
                </h1>
                <p>
                  “See that clock? I put it seven minutes ahead. I thought Dad
                  would never notice. He fixed watches for a living.”
                </p>
                <div className="ls-signature">
                  Ah Ling <span lang="zh-Hant">阿玲</span>
                </div>
                <div className="ls-actions">
                  <button className="button primary" onClick={resume}>
                    <Play fill="currentColor" />
                    {bookmark ? 'Resume tour' : 'Play the tour'}
                  </button>
                  <button className="button" onClick={() => see('ling', cover)}>
                    Explore the tree <ArrowRight />
                  </button>
                </div>
                <p className="ls-small">
                  15 Cantonese notes · 3 min 39 sec · 1951–2025
                </p>
              </div>
            ) : (
              <div className="ls-reading-text">
                <div className="ls-overline">
                  <button onClick={() => show('places')}>
                    <MapPin />
                    {places[page.place][0]} · {dateOf(page)}
                  </button>
                  <span>
                    {index + 1} / {pages.length}
                  </span>
                </div>
                <div
                  key={page.id}
                  className="ls-words"
                  aria-live={playing ? 'off' : 'polite'}
                >
                  <h1>{page.title}</h1>
                  {quotation ? (
                    <div className="ls-cue">
                      <span>
                        <AudioLines />
                        {page.id === 'toronto'
                          ? 'Ah Ling’s reply'
                          : 'Dad’s cassette'}
                      </span>
                      <p>“{quotation}”</p>
                    </div>
                  ) : (
                    <p>{page.story}</p>
                  )}
                  <details>
                    <summary>Cantonese transcript</summary>
                    <p lang="zh-Hant">{note.text}</p>
                  </details>
                  {more()}
                  {page.id === 'california' && (
                    <button
                      className="text-action ls-cross"
                      onClick={() => read(pages[1])}
                    >
                      See the four names · 1956 <ArrowRight />
                    </button>
                  )}
                  {page.id === 'tea' && (
                    <button
                      className="text-action ls-cross"
                      onClick={() => read(pages[12])}
                    >
                      Find the sisters in California · 2003 <ArrowRight />
                    </button>
                  )}
                  {page.id === 'shop' && (
                    <details className="ls-reason">
                      <summary>Why seven minutes?</summary>
                      <p>
                        Dad closed at eight. If he went by the shop clock, we
                        had time for two songs before the news. He said he never
                        listened. Two notes in, he’d move his tea away from my
                        elbow.
                      </p>
                    </details>
                  )}
                </div>
                <div
                  className="ls-playback"
                  role="group"
                  aria-label="Tour controls"
                >
                  <div className="ls-progress" aria-hidden>
                    <i
                      style={{
                        width:
                          Math.min(
                            100,
                            Math.max(
                              0,
                              (100 *
                                (here
                                  ? guide.time - note.at
                                  : finished && last
                                    ? note.end - note.at
                                    : 0)) /
                                (note.end - note.at),
                            ),
                          ) + '%',
                      }}
                    />
                  </div>
                  <button
                    className="icon"
                    disabled={!index}
                    aria-label="Previous memory"
                    onClick={() => step(-1)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    className="button primary"
                    onClick={() =>
                      playing
                        ? pause()
                        : finished && last
                          ? guide.start(pages[0])
                          : guide.start(page, here)
                    }
                  >
                    {playing ? (
                      <>
                        <Pause fill="currentColor" />
                        Pause tour
                      </>
                    ) : (
                      <>
                        {finished && last ? (
                          <RotateCcw />
                        ) : (
                          <Play fill="currentColor" />
                        )}
                        {playLabel}
                      </>
                    )}
                  </button>
                  <button
                    className="icon"
                    aria-label={last ? 'Finish tour' : 'Next memory'}
                    onClick={() => (last ? show('finish') : step(1))}
                  >
                    {last ? <ArrowRight /> : <ChevronRight />}
                  </button>
                  <button
                    className="icon"
                    aria-label={guide.mute ? 'Unmute tour' : 'Mute tour'}
                    onClick={guide.toggleSound}
                  >
                    {guide.mute ? <VolumeX /> : <Volume2 />}
                  </button>
                </div>
                {guide.error && (
                  <p role="alert">
                    The recording couldn’t play. Try again, or use the arrows to
                    read at your own pace.
                  </p>
                )}
                <Together page={page} see={see} />
              </div>
            )}
          </section>
        ) : (
          <>
            <div className="ls-tree-top">
              <button
                className="text-action"
                onClick={() => (id === 'ling' ? read(page) : see('ling', page))}
              >
                <ArrowLeft />
                {id === 'ling' ? 'Open story' : 'Back to Ah Ling'}
              </button>
              <button className="text-action" onClick={() => show('find')}>
                <Search />
                Find someone
              </button>
            </div>
            <section className="ls-kin">
              <PortraitRing
                entry={focus}
                index={kin}
                portrait={(member) => (
                  <Portrait id={member as PersonID} near={page} />
                )}
                href={(member, own) =>
                  linkTo(
                    own && active
                      ? story(page)
                      : tree(member as PersonID, page),
                  )
                }
                centerTitle={
                  active
                    ? 'Open memories of ' + person.name
                    : 'See relatives of ' + person.name
                }
                onChoose={(member, own) =>
                  own
                    ? show(active ? 'years' : 'relatives')
                    : see(member as PersonID, page)
                }
                showList={() => show('relatives')}
              />
              <article className="ls-biography">
                <div className="ls-overline">
                  <span>{tag}</span>
                  <span>
                    {'died' in person
                      ? person.born + '–' + person.died
                      : 'Born ' + person.born}
                  </span>
                </div>
                <h1>
                  {person.name} <span lang="zh-Hant">{person.zh}</span>
                </h1>
                <p>{person.note}</p>
                {active ? (
                  <div className="ls-person-print">
                    <div className="ls-person-caption">
                      <span>
                        {dateOf(page)} · {ageIn(id, page)}
                      </span>
                      <button onClick={() => show('years')}>
                        {count(entries.length, 'photo')} <Search />
                      </button>
                    </div>
                    <div className="ls-pair-print">
                      <Print
                        page={page}
                        see={see}
                        byline={false}
                        open={() => show('print')}
                      />
                    </div>
                    <div className="ls-related">
                      <button
                        className="ls-open-story"
                        onClick={() => read(page)}
                      >
                        <span>
                          {page.title} <ArrowRight />
                        </span>
                        <span>
                          {places[page.place][0]} · {page.source}
                        </span>
                      </button>
                      {more()}
                      <Together page={page} except={id} see={see} />
                    </div>
                  </div>
                ) : (
                  <button
                    className="text-action"
                    onClick={() => show('relatives')}
                  >
                    Find a relative <ArrowRight />
                  </button>
                )}
              </article>
            </section>
            {active && (
              <section className="ls-bottom ls-life">
                <div className="ls-bottom-label">
                  <span>{person.name} through the years</span>
                  <button onClick={() => show('years')}>
                    <Search />
                    Who was there?
                  </button>
                </div>
                <Strip
                  pages={entries}
                  person={id}
                  current={page}
                  select={(p) => see(id, p)}
                />
              </section>
            )}
          </>
        )}
        {!isTree && (
          <section className="ls-bottom">
            <div className="ls-bottom-label">
              <span>{isCover ? 'Explore by year' : 'Family album'}</span>
              <button onClick={() => show('find')}>
                <Search />
                Find someone
              </button>
            </div>
            <Strip pages={pages} current={page} select={read} />
          </section>
        )}
      </main>
      <footer className="ls-foot">
        <button onClick={() => show('about')}>
          <Info />
          Fictional family · Illustrations and synthetic voices
        </button>
        <button onClick={() => go(initial)}>
          Seven Minutes Fast · LifeStory
        </button>
      </footer>
      {(panel === 'find' || panel === 'relatives') && (
        <Directory
          relative={panel === 'relatives' ? id : undefined}
          see={see}
          close={close}
          near={page}
        />
      )}
      {panel === 'places' && <Places page={page} read={read} close={close} />}
      {panel === 'about' && <AboutAlbum close={close} home={home} />}
      {panel === 'years' && (
        <ThroughYears close={close} id={id} page={page} select={see} />
      )}
      {panel === 'print' && (
        <Modal title={page.title} close={close} wide>
          <Print large page={page} see={see} />
          <p className="ls-small">
            {dateOf(page)} · {page.source}
          </p>
          <Together page={page} see={see} />
        </Modal>
      )}
      {panel === 'film' && (
        <Modal title="Inside the watch shop" close={close}>
          <video
            className="ls-film"
            autoPlay
            muted
            playsInline
            controls
            src={file('watchmaker.mp4')}
            aria-label="A silent film of Mr Lau working under a row of clocks"
          />
          <p className="ls-small">A short clip from the illustrated story.</p>
        </Modal>
      )}
      {panel === 'sound' && speaker && (
        <Modal title={speaker.label} close={close}>
          <div className="stack ls-recording">
            <audio
              controls
              autoPlay
              src={file(page.sound + '.mp3')}
              aria-label={speaker.label}
            />
            <p lang="zh-Hant">{speaker.zh}</p>
            <p>{speaker.en}</p>
          </div>
        </Modal>
      )}
      {panel === 'finish' && (
        <Modal title="Whose voice would you keep?" close={close}>
          <div className="ls-end stack">
            <Portrait id="ling" near={pages.at(-1)!} />
            <p>
              Pick a photograph from your family. Who could tell you something
              about it that you can’t see?
            </p>
            <button className="button" onClick={() => see('ling', page)}>
              Explore Ah Ling’s family tree <ArrowRight />
            </button>
            <button
              className="text-action"
              onClick={() => guide.start(pages[0])}
            >
              <RotateCcw />
              Play again
            </button>
            {home && <TourSignup home={home} />}
          </div>
        </Modal>
      )}
    </div>
  )
}
