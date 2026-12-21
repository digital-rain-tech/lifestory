'use client'
/* eslint-disable @next/next/no-img-element -- The fictional prints also run in a portable offline album. */
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Expand,
  UsersRound,
} from 'lucide-react'
import {
  ageIn,
  closestPortrait,
  dateOf,
  people,
  places,
  type Page,
  type PersonID,
} from '@/lib/ah-ling'

// The offline exporter supplies only the explicitly listed assets for this story.
declare const ALBUM_FILES: Record<string, string> | undefined
export function file(name: string) {
  return typeof ALBUM_FILES === 'undefined'
    ? '/ah-ling/' + name
    : ALBUM_FILES[name]
}
export const photo = (p: Page) => file(p.id + '.webp')
export function Portrait({ id, near }: { id: PersonID; near: Page }) {
  const page = closestPortrait(id, near)
  if (!page)
    return (
      <span aria-hidden className="portrait monogram" lang="zh-Hant">
        {people[id].zh.slice(-1)}
      </span>
    )
  const [, x, y, z] = page.tags.find((t) => t[0] === id)!
  // Clamp each edge when a face is near a border of the print.
  const offset = (n: number, scale: number) =>
    Math.min(0, Math.max(1 - scale, 0.5 - scale * n)) * 100 + '%'
  return (
    <span aria-hidden className="portrait">
      <img
        src={photo(page)}
        draggable={false}
        alt=""
        style={{
          maxWidth: 'none',
          width: z * 100 + '%',
          left: offset(x, z),
          top: offset(y, (z * 928) / 1232),
        }}
      />
    </span>
  )
}
type See = (id: PersonID, p: Page) => void
export function Together({
  page,
  see,
  except,
}: {
  page: Page
  see: See
  except?: PersonID
}) {
  const others = page.tags.filter(([id]) => id !== except)
  if (!others.length) return null
  return (
    <div className="ls-together" aria-label="People in this photo" role="group">
      {others.map(([id]) => (
        <button
          key={id}
          onClick={() => see(id, page)}
          aria-label={'Explore ' + people[id].name + ' in the tree'}
        >
          <Portrait id={id} near={page} />
          <span>
            {people[id].name}
            <small>{page.id === 'tea' ? people[id].zh : ageIn(id, page)}</small>
          </span>
        </button>
      ))}
    </div>
  )
}

export function Print({
  page,
  see,
  open,
  large = false,
  byline = true,
}: {
  page: Page
  see: See
  open?: () => void
  large?: boolean
  byline?: boolean
}) {
  const [show, set] = useState(false)
  return (
    <figure className={'ls-print' + (large ? ' ls-enlarged' : '')}>
      <div className="ls-picture">
        {open ? (
          <button
            className="ls-expand"
            aria-label={'Enlarge ' + page.title}
            onClick={open}
          >
            <img
              src={photo(page)}
              alt={page.alt}
              width={1232}
              height={928}
              fetchPriority="high"
            />
            <span>
              <Expand />
            </span>
          </button>
        ) : (
          <img src={photo(page)} alt={page.alt} width={1232} height={928} />
        )}
        {show &&
          page.tags.map(([id, x, y], n) => (
            <button
              key={id}
              className="ls-pin"
              title={people[id].name}
              aria-label={'Find ' + people[id].name}
              style={{ left: x * 100 + '%', top: y * 100 + '%' }}
              onClick={() => see(id, page)}
            >
              {page.tags.length < 5 ? people[id].name : n + 1}
            </button>
          ))}
      </div>
      {byline && (
        <figcaption>
          <span>
            {page.area}, {page.year}
          </span>
          <button
            aria-pressed={show}
            className="ls-tag-toggle"
            onClick={() => set(!show)}
          >
            <UsersRound />
            {show ? 'Hide tags' : 'Who’s here?'}
          </button>
        </figcaption>
      )}
      {show && (
        <div className="ls-key">
          {page.tags.map(([id], i) => (
            <button key={id} onClick={() => see(id, page)}>
              {page.tags.length >= 5 && i + 1 + '. '}
              {people[id].name} <ArrowRight />
            </button>
          ))}
        </div>
      )}
    </figure>
  )
}

type StripProps = {
  pages: Page[]
  current: Page
  select: (p: Page) => void
  person?: PersonID
}
export function Strip({ pages, current, select, person }: StripProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [limits, setLimits] = useState([false, false])
  useEffect(() => {
    const track = ref.current!
    function measure() {
      const left = track.scrollLeft > 2,
        right = track.scrollWidth - track.clientWidth - track.scrollLeft > 2
      setLimits(([a, b]) =>
        a === left && b === right ? [a, b] : [left, right],
      )
    }
    const observer = new ResizeObserver(measure)
    observer.observe(track)
    track.addEventListener('scroll', measure)
    return () => {
      observer.disconnect()
      track.removeEventListener('scroll', measure)
    }
  }, [pages.length])
  useEffect(() => {
    const track = ref.current
    const item = track?.querySelector<HTMLElement>('[aria-current]')
    if (!item || !track) return
    const left = item.offsetLeft - (track.clientWidth - item.offsetWidth) / 2
    track.scrollTo({
      left,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    })
  }, [current, person, pages.length])
  function scroll(direction: number) {
    const track = ref.current!
    track.scrollBy({
      left: direction * track.clientWidth * 0.77,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    })
  }
  return (
    <div
      className={'ls-strip' + (person ? ' ls-portraits' : '')}
      role="group"
      aria-label={
        person ? people[person].name + ' through the years' : 'Browse by year'
      }
    >
      <button
        className="icon"
        disabled={!limits[0]}
        aria-label="Scroll to earlier years"
        onClick={() => scroll(-1)}
      >
        <ChevronLeft />
      </button>
      <div className="ls-track" ref={ref}>
        {pages.map((p) => (
          <button
            key={p.id}
            onClick={() => select(p)}
            title={p.title + ' · ' + dateOf(p)}
            aria-label={
              dateOf(p) +
              ', ' +
              p.title +
              ', ' +
              places[p.place][0] +
              (person ? ', ' + ageIn(person, p) : '')
            }
            aria-current={current === p ? 'true' : undefined}
          >
            {person ? (
              <Portrait id={person} near={p} />
            ) : (
              <img src={photo(p)} alt="" />
            )}
            <span>{p.year}</span>
            {person && <small>{ageIn(person, p)}</small>}
          </button>
        ))}
      </div>
      <button
        className="icon"
        disabled={!limits[1]}
        aria-label="Scroll to later years"
        onClick={() => scroll(1)}
      >
        <ChevronRight />
      </button>
    </div>
  )
}
