'use client'
/* eslint-disable @next/next/no-img-element -- The fictional album also opens from a standalone file. */
import { useState } from 'react'
import { ArrowRight, ChevronRight, MapPin, Search } from 'lucide-react'
import {
  cover,
  dateOf,
  ids,
  kin,
  memories,
  pages,
  people,
  places,
  type Page,
  type PersonID,
  type Place,
} from '@/lib/ah-ling'
import { Modal, count } from '../common'
import { Portrait, photo } from './photos'

export function Directory({
  close,
  see,
  near,
  relative,
}: {
  close: () => void
  see: (id: PersonID, p: Page) => void
  near: Page
  relative?: PersonID
}) {
  const [query, setQuery] = useState('')
  const relatives = relative ? kin.get(relative)!.relatives : undefined
  const pool = relatives ? relatives.map((r) => r.person.id as PersonID) : ids
  const match = pool.filter((id) => {
    const person = people[id]
    return [
      person.name,
      person.zh,
      person.term,
      person.kin,
      person.note,
      memories(id)
        .map((m) => places[m.place].join(' '))
        .join(' '),
    ]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  })
  return (
    <Modal
      title={relative ? people[relative].name + '’s relatives' : 'Find someone'}
      close={close}
    >
      <label className="ls-search">
        <Search />
        <input
          type="search"
          aria-label="Search family"
          placeholder="Name, family term or place"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="ls-list">
        {match.map((id) => {
          const p = people[id]
          const relationship = relatives?.find((r) => r.person.id === id)?.role
          return (
            <button key={id} onClick={() => see(id, near)}>
              <Portrait id={id} near={near} />
              <span>
                {p.name} <span lang="zh-Hant">{p.zh}</span>
                <small>
                  {relationship
                    ? relationship[0].toUpperCase() + relationship.slice(1)
                    : p.kin}{' '}
                  · {count(memories(id).length, 'photo')}
                </small>
              </span>
              <ChevronRight />
            </button>
          )
        })}
        {!match.length && (
          <p>No names found. Try a place or another spelling.</p>
        )}
      </div>
    </Modal>
  )
}

export function Places({
  page,
  read,
  close,
}: {
  page: Page
  read: (p: Page) => void
  close: () => void
}) {
  const [location, setLocation] = useState<Place>(page.place)
  const photos = pages.filter((p) => p.place === location)
  const names = ids.filter((id) =>
    photos.some((p) => p.tags.some((t) => t[0] === id)),
  )
  return (
    <Modal title="Where the family went" close={close}>
      <div className="ls-places">
        {(Object.keys(places) as Place[]).map((id) => (
          <button
            key={id}
            aria-pressed={location === id}
            onClick={() => setLocation(id)}
          >
            <MapPin />
            {places[id][0]} <span lang="zh-Hant">{places[id][1]}</span>
          </button>
        ))}
      </div>
      <p className="ls-count">
        {count(photos.length, 'photo')} ·{' '}
        {count(names.length, 'person', 'people')}
      </p>
      <div className="ls-list" key={location}>
        {photos.map((p) => (
          <button key={p.id} onClick={() => read(p)}>
            <img src={photo(p)} alt="" />
            <span>
              {p.title}
              <small>
                {p.area} · {dateOf(p)}
              </small>
            </span>
            <ArrowRight />
          </button>
        ))}
      </div>
    </Modal>
  )
}

export function AboutAlbum({
  close,
  home,
}: {
  close: () => void
  home: string
}) {
  return (
    <Modal close={close} title="About this album">
      <div className="stack">
        <p>
          <em>Seven Minutes Fast</em> is a fictional story about Ah Ling and her
          father. This album follows five generations of their family.
        </p>
        <p>
          The scenes are illustrations. The Cantonese voice notes use synthetic
          speech. The dates and notes about scans are part of the story.
        </p>
        <p>
          Choose a year or tap a face to follow someone through the album.
          Family terms describe their relationship to Ah Ling. A portrait shows
          the closest available photograph, even if it’s from another year.
        </p>
        {home && (
          <a className="text-action" href={home + '#join'}>
            Start your own album <ArrowRight />
          </a>
        )}
      </div>
    </Modal>
  )
}

export function ThroughYears({
  id,
  page,
  select,
  close,
}: {
  id: PersonID
  page: Page
  select: (id: PersonID, p: Page) => void
  close: () => void
}) {
  const [other, set] = useState<PersonID | ''>('')
  const all = memories(id)
  const pool = ids.filter(
    (next) => next !== id && all.some((p) => p.tags.some((t) => t[0] === next)),
  )
  const matches = other
    ? all.filter((p) => p.tags.some((t) => t[0] === other))
    : all
  return (
    <Modal title={people[id].name + ' through the years'} close={close}>
      {pool.length > 0 && (
        <label className="ls-pair">
          In photos with
          <select
            value={other}
            onChange={(e) => set(e.target.value as PersonID | '')}
          >
            <option value="">Everyone</option>
            {pool.map((p) => (
              <option value={p} key={p}>
                {people[p].name} (
                {all.filter((m) => m.tags.some((t) => t[0] === p)).length})
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="ls-list">
        {matches.map((p) => (
          <button
            key={p.id}
            aria-current={p === page ? 'true' : undefined}
            onClick={() => select(id, p)}
          >
            <img src={photo(p)} alt="" />
            <span>
              {dateOf(p)} · {p.title}
              <small>{p.tags.map((t) => people[t[0]].name).join(', ')}</small>
            </span>
            <ChevronRight />
          </button>
        ))}
        {!all.length && (
          <button onClick={() => select('ling', cover)}>
            Back to Ah Ling <ArrowRight />
          </button>
        )}
      </div>
    </Modal>
  )
}
