'use client'
/* eslint-disable @next/next/no-img-element -- Read private photos through the album gate. */
import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Play,
} from 'lucide-react'
import {
  type Entry,
  type Family,
  type Memory,
  type Tour,
  initials,
  treeURL,
} from '@/lib/family'
import { ClipPlayer, Portrait, preview } from './common'
import { VoicePlayer } from './voices'
import type { Album } from '@/lib/model'

export function Face({ entry }: { entry: Entry }) {
  return entry.portrait ? (
    <Portrait {...entry.portrait} small />
  ) : (
    <span aria-hidden="true" className="portrait monogram">
      {initials(entry.person.name)}
    </span>
  )
}

type ReadProps = {
  album: Album
  entry: Entry
  memory: Memory
  index: Family
  viewPhoto?: () => void
}
export function MemoryPage({
  album,
  entry,
  memory,
  index,
  viewPhoto,
}: ReadProps) {
  const others = memory.people.filter((p) => p.id !== entry.person.id)
  if ('voice' in memory) {
    const story = memory.voice
    const picture = album.photos.find((p) => p.id === story.photo_id)
    const first =
      story.voice?.cues.find((c) => c.speaker_id === entry.person.id) ??
      story.voice?.cues.find((c) => c.subject_id === entry.person.id)
    return (
      <article className="memory-leaf">
        {picture && (
          <img
            src={preview(picture)}
            width={picture.width}
            height={picture.height}
            alt={picture.title}
          />
        )}
        <VoicePlayer album={album} story={story} startMs={first?.at_ms} />
        {story.body && <p className="tree-caption">{story.body}</p>}
      </article>
    )
  }
  return (
    <article className="memory-leaf">
      {'photo' in memory ? (
        <>
          <a
            className="tree-print"
            href={viewPhoto ? '#tour' : '#photo/' + memory.photo.id}
            onClick={
              viewPhoto
                ? (e) => {
                    e.preventDefault()
                    viewPhoto()
                  }
                : undefined
            }
            aria-label={'Open photo ' + memory.photo.title}
          >
            <img
              src={preview(memory.photo)}
              width={memory.photo.width}
              height={memory.photo.height}
              alt={memory.photo.title}
            />
            <span>
              {[memory.photo.title, memory.photo.taken]
                .filter(Boolean)
                .join(', ')}{' '}
              <ArrowUpRight />
            </span>
          </a>
          {memory.story && (
            <div className="tree-quote">
              {memory.story.audio_mime && (
                <VoicePlayer album={album} story={memory.story} />
              )}
              {memory.story.body && (
                <blockquote>“{memory.story.body}”</blockquote>
              )}
              {!memory.story.audio_mime && <p>{memory.story.narrator}</p>}
            </div>
          )}
          {!memory.story && memory.photo.caption && (
            <p className="tree-caption">{memory.photo.caption}</p>
          )}
        </>
      ) : (
        <div className="tree-clip">
          <h3>{memory.clip.title}</h3>
          <ClipPlayer clip={memory.clip} />
        </div>
      )}
      {others.length > 0 && (
        <div className="other-faces">
          <p>{'photo' in memory ? 'Also in this photo' : 'Also tagged'}</p>
          <div>
            {others.map((p) => (
              <a key={p.id} href={treeURL(p.id)} className="text-action">
                <Face entry={index.get(p.id)!} />
                {p.name}
              </a>
            ))}
          </div>
        </div>
      )}
    </article>
  )
}

export function Reader({
  album,
  index,
  entry,
  play,
  select,
  manage,
  active,
}: {
  album: Album
  index: Family
  manage: boolean
  active?: string
  entry: Entry
  play: TourProps['setTour']
  select: (m: Memory) => void
}) {
  const { person } = entry
  const [companion, filter] = useState('')
  const companions = Array.from(
    new Map(
      entry.memories
        .flatMap((m) => m.people)
        .filter((p) => p.id !== person.id)
        .map((p) => [p.id, p]),
    ).values(),
  )
  const withId = companions.some((p) => p.id === companion) ? companion : ''
  const memories = withId
    ? entry.memories.filter((m) => m.people.some((p) => p.id === withId))
    : entry.memories
  const setPage = (n: number) => {
    if (memories[n]) select(memories[n])
  }
  const current = Math.max(
    0,
    memories.findIndex((m) => m.key === active),
  )
  const memory = memories[current]
  const open = (at: number, playing: boolean) => {
    play({
      stops: memories.map((m) => ({ key: m.key, personId: person.id })),
      at,
      playing,
      back: treeURL(person.id),
    })
    window.location.hash = 'tour'
  }
  return (
    <section
      className="tree-reader"
      tabIndex={-1}
      aria-label={'Memories of ' + person.name}
    >
      <div className="reader-head">
        <h2>
          {manage ? (
            <a
              href={'#person/' + person.id}
              aria-label={'Open ' + person.name + '’s page'}
            >
              {person.name} <ArrowUpRight />
            </a>
          ) : (
            person.name
          )}
        </h2>
        {memories.length > 1 && (
          <div className="pager">
            <button
              className="icon"
              aria-label="Previous memory"
              onClick={() =>
                setPage((current + memories.length - 1) % memories.length)
              }
            >
              <ChevronLeft />
            </button>
            <span aria-live="polite">
              {current + 1} / {memories.length}
            </span>
            <button
              className="icon"
              aria-label="Next memory"
              onClick={() => setPage((current + 1) % memories.length)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      {(entry.memories.length > 1 || companions.length > 0) && (
        <div className="tree-years">
          {!!companions.length && (
            <label>
              With
              <select
                value={withId}
                onChange={(e) => {
                  const next = e.target.value
                  filter(next)
                  const match = entry.memories.find(
                    (m) => !next || m.people.some((p) => p.id === next),
                  )
                  if (match) select(match)
                }}
              >
                <option value="">Anyone</option>
                {companions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {memories.length > 1 && (
            <button className="text-action" onClick={() => open(0, true)}>
              <Play />
              Through the years
            </button>
          )}
          {memories.length > 1 && (
            <div className="time-strip">
              {memories.map((m, i) => {
                const item =
                  'photo' in m
                    ? m.photo
                    : 'clip' in m
                      ? m.clip
                      : { title: 'Voice story', taken: '' }
                return (
                  <button
                    key={m.key}
                    aria-pressed={current === i}
                    aria-label={
                      item.title +
                      ', ' +
                      (item.taken || 'Date unknown') +
                      ', memory ' +
                      (i + 1)
                    }
                    onClick={() => setPage(i)}
                  >
                    {'voice' in m ? 'Voice' : item.taken || 'Undated'}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
      {memory ? (
        <MemoryPage
          album={album}
          viewPhoto={manage ? undefined : () => open(current, false)}
          key={memory.key}
          index={index}
          entry={entry}
          memory={memory}
        />
      ) : (
        <div className="no-memory">
          <p>No memories tagged yet.</p>
          {manage && (
            <>
              <p>
                Find {person.name} in a photo or add a recording from their
                page.
              </p>
              <a href={'#person/' + person.id} className="button">
                Open their page <ArrowRight />
              </a>
            </>
          )}
        </div>
      )}
    </section>
  )
}

export type TourProps = {
  tour: Tour | null
  setTour: (next: Tour | null) => void
}
