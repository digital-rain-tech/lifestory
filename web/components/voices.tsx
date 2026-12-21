'use client'
import { useRef, useState, type ReactNode } from 'react'
import { Mic, Pencil, Play, Search } from 'lucide-react'
import { editor, type Album, type Story, type VoiceCue } from '@/lib/model'
import {
  activeCue,
  clockAt,
  listeningTree,
  matchingVoices,
  passages,
  type ListenFor,
} from '@/lib/voice-credits'
import { appearances } from '@/lib/face-review'
import { Modal, Portrait, Recording } from './common'
import type { Controls } from './forms'

function Branch({
  album,
  current,
  tree,
  jump,
}: {
  album: Album
  current: VoiceCue
  tree: ReturnType<typeof listeningTree>
  jump: (at: number) => void
}) {
  const person = (id: string) => {
    const name = album.people.find((p) => p.id === id)?.name
    const face = appearances(album, id)[0]
    const photo = face && album.photos.find((p) => p.id === face.photo_id)
    const at = tree.starts.get(id)
    const Tag = at === undefined ? 'span' : 'button'
    return (
      <Tag
        className="voice-relative"
        {...(at !== undefined && {
          type: 'button' as const,
          'aria-label': 'Hear ' + name + ' from ' + clockAt(at),
          onClick: () => jump(at),
        })}
        data-speaking={current.speaker_id === id || undefined}
        data-subject={current.subject_id === id || undefined}
      >
        {face && photo && <Portrait photo={photo} marker={face} small />}
        {name}
        {at !== undefined && <Play size={12} fill="currentColor" aria-hidden />}
      </Tag>
    )
  }
  function branch(id: string): ReactNode {
    const next = tree.children.get(id)
    return (
      <li key={id}>
        {person(id)}
        {!!next?.length && <ul>{next.map(branch)}</ul>}
      </li>
    )
  }
  // Use a list for larger or non-hierarchical connections. It can show
  // multiple parents without duplicating a branch or inventing a marriage.
  const simple =
    tree.roots.length === 1 &&
    tree.links.every((r) => r.kind === 'parent') &&
    tree.links.length <= 5 &&
    tree.links.filter((r) => !tree.children.has(r.to_id)).length <= 2 &&
    [...tree.children.values()].reduce((n, list) => n + list.length, 0) ===
      tree.links.length
  if (simple) {
    const link = tree.links[0]
    const parent = album.people.find((p) => p.id === link.from_id)?.name
    const child = album.people.find((p) => p.id === link.to_id)?.name
    return (
      <div>
        <small>
          {tree.links.length === 1
            ? child + ' is ' + parent + '’s child.'
            : 'Tap a play symbol to hear that person.'}
        </small>
        <ul
          className="voice-tree"
          aria-label="Family tree, parents above children"
        >
          {tree.roots.map(branch)}
        </ul>
      </div>
    )
  }
  return (
    <ul className="voice-links" aria-label="Family relationships">
      {tree.links.map((r) => (
        <li key={r.id}>
          {person(r.from_id)}
          <span>
            is{' '}
            {r.kind === 'parent'
              ? 'a parent'
              : r.kind === 'sibling'
                ? 'a sibling'
                : 'a partner'}{' '}
            of
          </span>
          {person(r.to_id)}
        </li>
      ))}
    </ul>
  )
}

export function VoicePlayer({
  album,
  story,
  startMs = 0,
  treeChoice,
}: {
  album: Album
  story: Story
  startMs?: number
  treeChoice?: [boolean, (v: boolean) => void]
}) {
  const cues = passages(album, story)
  const [at, setAt] = useState(startMs)
  const [from, setFrom] = useState(startMs)
  const container = useRef<HTMLDivElement>(null)
  const current = activeCue(cues, at)
  const localChoice = useState(false)
  const [open, toggle] = treeChoice ?? localChoice
  const tree = listeningTree(cues, album.relationships)
  const same = !!current.speaker_id && current.speaker_id === current.subject_id
  function jump(ms: number) {
    const audio = container.current?.querySelector('audio')
    if (!audio) return
    setAt(ms)
    // Also cover a first tap before the browser has loaded the duration.
    setFrom(ms)
    audio.currentTime = ms / 1000
    void audio.play().catch(() => {
      // Native playback controls and the reload action remain available.
    })
  }
  return (
    <div ref={container} className="voice-player">
      <div className="voice-labels" role="status" aria-atomic="true">
        <b>
          {current.speaker} {same ? 'telling their own story' : 'speaking'}
        </b>
        {current.subject && !same && <span>About {current.subject}</span>}
      </div>
      <Recording
        id={story.id}
        narrator={current.speaker}
        startMs={from}
        onTime={(ms) => {
          const cue = activeCue(cues, ms)
          if (cue.at_ms !== current.at_ms) setAt(cue.at_ms)
        }}
      />
      {!!tree.links.length && (
        <>
          <button
            type="button"
            className="text-action"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            {open ? 'Hide tree' : 'Show tree'}
          </button>
          {open && (
            <Branch album={album} tree={tree} current={current} jump={jump} />
          )}
        </>
      )}
    </div>
  )
}

export function VoiceEditLink({
  album,
  show,
  story,
}: Controls & { story: Story }) {
  if (!story.voice || !editor(album.access.authority)) return null
  return (
    <button
      type="button"
      className="text-action"
      onClick={() => show({ type: 'credits', story })}
    >
      <Pencil /> Speakers and photo
    </button>
  )
}

export function VoiceSearch({ album, show }: Controls) {
  const [term, setTerm] = useState('')
  const [filter, setFilter] = useState<ListenFor>('all')
  const [open, toggle] = useState(false)
  if (album.kind !== 'family' || !album.stories.some((s) => s.audio_mime))
    return null
  const matches = open ? matchingVoices(album, term, filter) : []
  return (
    <section className="voice-search">
      <button
        type="button"
        className="text-action"
        onClick={() => toggle(true)}
        aria-haspopup="dialog"
      >
        <Search /> Find a voice
      </button>
      {open && (
        <Modal title="Find a voice" close={() => toggle(false)}>
          <div className="voice-results">
            <label>
              Whose voice or story?
              <input
                type="search"
                placeholder="Type a name"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
            </label>
            <div
              role="group"
              className="voice-filters"
              aria-label="How they appear"
            >
              {(['all', 'by', 'about'] as const).map((role) => (
                <button
                  type="button"
                  aria-pressed={filter === role}
                  key={role}
                  onClick={() => setFilter(role)}
                >
                  {role === 'all' ? 'All' : role === 'by' ? 'Told by' : 'About'}
                </button>
              ))}
            </div>
            {!matches.length && (
              <p role="status">
                No recordings found. Try another name or choose All.
              </p>
            )}
            {matches.map(({ story, cue }) => (
              <article key={story.id + '-' + filter + '-' + cue.at_ms}>
                {story.body && <p>{story.body}</p>}
                {cue.at_ms > 0 && <small>Starts at {clockAt(cue.at_ms)}</small>}
                <VoicePlayer album={album} story={story} startMs={cue.at_ms} />
                <VoiceEditLink
                  album={album}
                  show={(panel) => {
                    toggle(false)
                    show(panel)
                  }}
                  story={story}
                />
              </article>
            ))}
          </div>
        </Modal>
      )}
    </section>
  )
}

export function RecordButton({ album, show }: Controls) {
  if (album.kind !== 'family' || album.access.authority === 'viewer')
    return null
  return (
    <button className="button" onClick={() => show({ type: 'voice' })}>
      <Mic />
      Record a story
    </button>
  )
}
