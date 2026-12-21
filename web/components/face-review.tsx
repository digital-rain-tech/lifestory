'use client'
/* eslint-disable @next/next/no-img-element -- Album previews use short-lived private redirects. */
import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Pin,
  Undo2,
  UserRound,
} from 'lucide-react'
import type { Album, Marker, Photo } from '@/lib/model'
import type { FaceDecision } from '@/lib/actions'
import {
  appearances,
  attached,
  previewFace,
  type Change,
} from '@/lib/face-review'
import {
  Alert,
  Busy,
  Portrait,
  count,
  failure,
  preview,
  useTask,
  type Save,
} from './common'

type Props = {
  album: Album
  marker: string
  save: Save
  // The private player can also run with the fictional, offline demo.
  source?: (photo: Photo) => string
  suggestion?: (marker: Marker) => string | undefined
}
type Plan = {
  decision: Change
  version: string
  title: string
  message: string
  impacts: ReturnType<typeof previewFace>['impacts']
}

export default function FaceReview({
  album,
  marker,
  save,
  source,
  suggestion,
}: Props) {
  const [selected, select] = useState(marker)
  const [choosing, choose] = useState(false)
  const [query, search] = useState('')
  const [plan, setPlan] = useState<Plan>()
  const [notice, setNotice] = useState('')
  const { run, busy, error, setError } = useTask()
  const top = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const review = album.faceReview
  const face = album.markers.find((f) => f.id === selected)
  const photo = album.photos.find((p) => p.id === face?.photo_id)
  useLayoutEffect(() => {
    const list = strip.current
    const current = list?.querySelector('button[aria-pressed="true"]')
    if (!list || !current) return
    const item = current.getBoundingClientRect(),
      bounds = list.getBoundingClientRect()
    // Keep the selected crop visible without scrolling the photo off screen.
    if (item.right > bounds.right || item.left < bounds.left)
      list.scrollLeft +=
        item.left - bounds.left - (bounds.width - item.width) / 2
  }, [selected, review?.version, plan, choosing])
  if (!review || !face || !photo)
    return <Alert error="This face is no longer available. Reopen the photo." />
  const person = album.people.find((p) => p.id === face.person_id)
  const related = attached(album, face.id)
  const blocked = !!(related.questions.length || related.stories.length)
  const entries = person ? appearances(album, person.id) : []
  const primary = entries[0]
  const last = review.undo?.marker === selected ? review.undo : undefined
  const suggested = !person && !blocked ? suggestion?.(face) : undefined
  const inPhoto = new Set(
    album.markers
      .filter((m) => m.photo_id === photo.id)
      .map((m) => m.person_id),
  )
  const candidate = album.people.find(
    (p) =>
      p.id === suggested &&
      !face.excluded?.includes(p.id) &&
      !inPhoto.has(p.id),
  )
  const choices = album.people.filter(
    (p) =>
      p.id !== face.person_id &&
      p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  )
  const image = (photo: Photo) => source?.(photo) ?? preview(photo)
  const portrait = (m?: Marker) => {
    const p = m && album.photos.find((item) => item.id === m.photo_id)
    return p && m ? (
      <Portrait photo={p} marker={m} source={source?.(p)} small />
    ) : (
      <span className="face-empty">
        <UserRound aria-hidden="true" />
      </span>
    )
  }
  function showTop() {
    // Restore context after a long list, including when the dialog itself scrolled.
    requestAnimationFrame(() => {
      top.current?.focus({ preventScroll: true })
      top.current?.scrollIntoView({ block: 'nearest' })
    })
  }
  function reset() {
    setPlan(undefined)
    choose(false)
    search('')
    setError('')
    setNotice('')
  }
  function propose(decision: Change, title: string, message: string) {
    setError('')
    try {
      const { impacts } = previewFace(album, decision)
      setPlan({ decision, version: review!.version, title, message, impacts })
      showTop()
    } catch (e) {
      setError(failure(e))
    }
  }
  function assign(id: string, name: string) {
    propose(
      { kind: 'assign', marker: selected, person: id },
      person
        ? 'Change ' + person.name + ' to ' + name + '?'
        : 'Is this ' + name + '?',
      'Saved this face as ' + name + '.',
    )
  }
  function commit(decision: FaceDecision, version: string, message: string) {
    void run(async () => {
      await save({ type: 'face', version, decision })
      reset()
      setNotice(message)
      showTop()
    })
  }
  const stale = plan && review.version !== plan.version
  const header = (
    <div className="face-heading" tabIndex={-1} ref={top}>
      {portrait(plan || choosing ? face : (primary ?? face))}
      <div>
        <h3>
          {plan?.title ??
            (choosing ? 'Who is this?' : (person?.name ?? 'Who is this?'))}
        </h3>
        <small>
          {plan || choosing || !person
            ? [photo.title, photo.taken].filter(Boolean).join(' · ')
            : count(entries.length, 'photo') +
              ' · ' +
              (primary?.pinned ? 'Pinned portrait' : 'Current portrait')}
        </small>
      </div>
    </div>
  )
  if (plan)
    return (
      <div className="face-review">
        {header}
        {plan.impacts.map(
          ({ id, name, from, to, oldPortrait, newPortrait }) => (
            <div className="face-impact" key={id}>
              <div>
                <b>{name}</b>
                <small>
                  {from === to
                    ? count(from, 'photo') + ' · Same tags'
                    : from + ' → ' + count(to, 'photo')}
                </small>
                <small>
                  {!newPortrait
                    ? 'No portrait left'
                    : oldPortrait?.id === newPortrait.id
                      ? 'Same portrait'
                      : 'New portrait'}
                </small>
              </div>
              <div className="face-diff" aria-hidden="true">
                {oldPortrait?.id !== newPortrait?.id && (
                  <>
                    {portrait(oldPortrait)}
                    <ArrowRight />
                  </>
                )}
                {portrait(newPortrait)}
              </div>
            </div>
          ),
        )}
        <p>
          {plan.decision.kind === 'portrait'
            ? 'This changes the portrait on the tree and the person’s page. All names stay the same.'
            : plan.decision.kind === 'reject'
              ? 'This name will stop appearing as a suggestion for this face. You can still choose it yourself.'
              : 'The photo stays in the album. All other tags stay the same.'}
        </p>
        <Alert
          error={
            stale
              ? 'The album changed. Go back and review this face again.'
              : error
          }
        />
        <div className="face-actions">
          <button
            className="button"
            disabled={busy}
            onClick={() => {
              reset()
              showTop()
            }}
          >
            Cancel
          </button>
          <button
            className="button primary"
            disabled={busy || !!stale}
            onClick={() => commit(plan.decision, plan.version, plan.message)}
          >
            {busy ? <Busy /> : <Check />}Save change
          </button>
        </div>
      </div>
    )

  if (choosing)
    return (
      <div className="face-review">
        {header}
        {album.people.length > 6 && (
          <input
            type="search"
            aria-label="Find a name"
            placeholder="Find a name"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        )}
        {person && !query && (
          <button
            className="button"
            onClick={() =>
              propose(
                { kind: 'assign', marker: selected, person: null },
                'Leave this face unnamed?',
                'The face is now unnamed.',
              )
            }
          >
            <UserRound /> Leave unnamed
          </button>
        )}
        <div className="face-names">
          {choices.map((p) => {
            const duplicate = inPhoto.has(p.id)
            return (
              <button
                key={p.id}
                disabled={duplicate}
                onClick={() => assign(p.id, p.name)}
              >
                {portrait(appearances(album, p.id)[0])}
                <span>
                  {p.name}
                  {duplicate ? (
                    <small>Already in this photo</small>
                  ) : face.excluded?.includes(p.id) ? (
                    <small>Previously ruled out</small>
                  ) : null}
                </span>
                {!duplicate && <ChevronRight />}
              </button>
            )
          })}
          {!choices.length && (
            <p>
              {query
                ? 'No matching names.'
                : 'No other names in the album yet.'}
            </p>
          )}
        </div>
        <Alert error={error} />
        <button
          className="button"
          onClick={() => {
            reset()
            showTop()
          }}
        >
          Cancel
        </button>
      </div>
    )

  return (
    <div className="face-review">
      {header}
      {(!!notice || last) && (
        <div className="face-status">
          <span role="status">{notice || 'Last face change'}</span>
          {last && (
            <button
              className="text-action"
              disabled={busy}
              onClick={() =>
                commit(
                  { kind: 'undo', id: last.id },
                  review.version,
                  'Change undone.',
                )
              }
            >
              <Undo2 />
              Undo
            </button>
          )}
        </div>
      )}
      {entries.length > 1 && (
        <div
          ref={strip}
          className="face-strip"
          role="group"
          aria-label="Choose a photo to review"
        >
          {entries.map((m) => {
            const item = album.photos.find((p) => p.id === m.photo_id)!
            return (
              <button
                key={m.id}
                disabled={busy}
                aria-pressed={selected === m.id}
                aria-label={'Review ' + item.title}
                onClick={() => {
                  reset()
                  select(m.id)
                }}
              >
                {portrait(m)}
                <small>{item.taken || item.title}</small>
                {m.pinned && <Pin aria-label="Pinned portrait" />}
              </button>
            )
          })}
        </div>
      )}
      <figure>
        <div className="face-photo">
          <img
            src={image(photo)}
            alt={photo.title}
            width={photo.width}
            height={photo.height}
          />
          <span
            aria-hidden="true"
            style={{
              left: face.x * 100 + '%',
              top: face.y * 100 + '%',
              width: Math.min(70, 100 / (face.zoom || 4)) + '%',
            }}
          />
        </div>
        <figcaption>
          {[photo.title, photo.taken, photo.place].filter(Boolean).join(' · ')}
        </figcaption>
      </figure>
      {blocked && (
        <div className="face-attached">
          <b>Keep this name for now</b>
          <p>Changing it would also move the memories linked to this face.</p>
          <ul>
            {related.questions.map((q) => (
              <li key={q.id}>{q.prompt}</li>
            ))}
            {related.stories.map((s) => (
              <li key={s.id}>
                {s.narrator} · {s.body || 'Voice recording'}
              </li>
            ))}
          </ul>
        </div>
      )}
      {candidate && (
        <div className="face-suggestion">
          <div>
            {portrait(appearances(album, candidate.id)[0])}
            <b>Could this be {candidate.name}?</b>
          </div>
          <div className="face-actions">
            <button
              className="button"
              disabled={busy}
              onClick={() =>
                propose(
                  { kind: 'reject', marker: selected, person: candidate.id },
                  'Rule out ' + candidate.name + '?',
                  'Suggestion dismissed.',
                )
              }
            >
              Rule out
            </button>
            <button
              className="button primary"
              disabled={busy}
              onClick={() => assign(candidate.id, candidate.name)}
            >
              Yes, {candidate.name}
            </button>
          </div>
        </div>
      )}
      <Alert error={error} />
      {!blocked && (
        <button
          className={'button' + (candidate ? '' : ' primary')}
          disabled={busy}
          onClick={() => {
            reset()
            choose(true)
            showTop()
          }}
        >
          {person
            ? 'Change this name'
            : candidate
              ? 'Someone else'
              : 'Choose a name'}
        </button>
      )}
      {person && !face.pinned && (
        <button
          className="button"
          disabled={busy}
          onClick={() =>
            propose(
              { kind: 'portrait', marker: selected },
              'Use this portrait for ' + person.name + '?',
              'Portrait pinned.',
            )
          }
        >
          <Pin /> Use as portrait
        </button>
      )}
    </div>
  )
}
