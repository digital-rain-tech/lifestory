'use client'
/* eslint-disable @next/next/no-img-element -- Album media goes through the authenticated route. */
import { useState } from 'react'
import {
  ArrowUpRight,
  Download,
  Film,
  BookOpen,
  ImagePlus,
  LockKeyhole,
  Mic,
  PenLine,
  Play,
  Plus,
  UserPlus,
} from 'lucide-react'
import {
  editor,
  editable,
  type Chapter,
  type Album,
  type Story,
} from '@/lib/model'
import { shownDetail } from '@/lib/shared-facts'
import { FactActions } from './photo-changes'
import { ItemActions, messageLabel } from './contributions'
import { timeline, orderChapters, together, type Moment } from '@/lib/timeline'
import type { Stop, Tour } from '@/lib/family'
import { preview, Recording, ClipPlayer, count, scoped } from './common'
import type { Controls } from './forms'
import { RecordButton, VoiceEditLink, VoicePlayer, VoiceSearch } from './voices'

function openTour() {
  window.location.hash = 'tour'
}
function storyStops(album: Album, items: Moment[]) {
  const stops: Stop[] = []
  for (const item of items) {
    const stories = album.stories.filter((s) => s.photo_id === item.photo?.id)
    if (stories.length) stops.push(...stories.map((s) => ({ key: s.id })))
    else stops.push({ key: (item.photo ?? item.clip).id })
  }
  return stops
}

function Message({ album, show, story }: Controls & { story: Story }) {
  return (
    <div className="moment-story">
      {album.kind === 'family' && story.audio_mime ? (
        <VoicePlayer album={album} story={story} />
      ) : (
        <>
          <strong>{story.narrator}</strong>
          {story.audio_mime && (
            <Recording id={story.id} narrator={story.narrator} />
          )}
        </>
      )}
      {story.body && <p className="caption">{story.body}</p>}
      <VoiceEditLink album={album} show={show} story={story} />
      {album.kind === 'workplace' && editable(album, story) && (
        <ItemActions
          item="story"
          id={story.id}
          label={messageLabel(story)}
          show={show}
          edit={{ type: 'editStory', story }}
        />
      )}
    </div>
  )
}

function Tile({
  album,
  show,
  item,
  watch,
}: Controls & { item: Moment; watch: () => void }) {
  const { photo, clip } = item
  const file = photo ?? clip
  const names = together(album, item)
  const manage = editor(album.access.authority)
  const work = album.kind === 'workplace'
  const stories = photo
    ? album.stories.filter((s) => s.photo_id === photo.id)
    : []
  const writing = work && photo && album.access.authority !== 'viewer'
  const openPhoto = manage && photo && (
    <a className="text-action" href={'#photo/' + photo.id}>
      Open photo <ArrowUpRight />
    </a>
  )
  const photoLabel =
    work && stories.length
      ? count(stories.length, 'message')
      : writing
        ? 'Write or record a message'
        : 'Photograph'
  return (
    <article className="moment">
      {photo ? (
        <button
          className="moment-photo"
          onClick={watch}
          aria-label={'View ' + photo.title}
        >
          <img
            loading="lazy"
            src={preview(photo, !work || album.photos.length > 1)}
            alt={photo.title}
            width={photo.width}
            height={photo.height}
          />
        </button>
      ) : (
        <ClipPlayer clip={clip} />
      )}
      <div className="moment-copy">
        <div className="eyebrow">
          {[shownDetail(file, 'taken'), shownDetail(file, 'place')]
            .filter(Boolean)
            .join(' · ') ||
            (photo
              ? photoLabel
              : clip.mime.startsWith('video/')
                ? 'Video'
                : 'Recording')}
        </div>
        <h3>
          <button onClick={watch}>
            {shownDetail(file, 'title')}
            <ArrowUpRight />
          </button>
        </h3>
        {!!names.length && (
          <p className="moment-people">
            {names.map((n) => n.name).join(' · ')}
          </p>
        )}
        {photo?.caption && <p className="caption">{photo.caption}</p>}
        {!work && photo && (
          <FactActions photo={photo} album={album} show={show} edit />
        )}
        {writing && (
          <div className="memory-actions">
            <button
              className="button primary"
              onClick={() => show({ type: 'story', photo })}
            >
              <PenLine />
              Add a memory
            </button>
            {openPhoto}
          </div>
        )}
        {work && editable(album, file) && (
          <ItemActions
            item={photo ? 'photo' : 'clip'}
            id={file.id}
            label={file.title}
            show={show}
            edit={photo ? { type: 'edit', photo } : { type: 'clip', clip }}
          />
        )}
        {stories.map((story) => (
          <Message key={story.id} album={album} show={show} story={story} />
        ))}
        {!work && photo && album.access.authority === 'contributor' && (
          <button
            className="text-action"
            onClick={() => show({ type: 'story', photo })}
          >
            <Mic />
            Add a memory
          </button>
        )}
        {!work && openPhoto}
        {!work && manage && clip && (
          <button
            className="text-action"
            onClick={() => show({ type: 'clip', clip })}
          >
            Edit clip <PenLine />
          </button>
        )}
      </div>
    </article>
  )
}
type Part = { chapter?: Chapter; items: Moment[] }
export default function Chapters({
  album,
  show,
  id,
  play,
}: Controls & { id?: string; play: (t: Tour) => void }) {
  const [person, choose] = useState('')
  const [withId, pair] = useState('')
  const manage = editor(album.access.authority)
  const add = album.access.authority !== 'viewer'
  const work = album.kind === 'workplace'
  const chapters = orderChapters(album.chapters)
  const selected = chapters.find((c) => c.id === id)
  const all = timeline(album)
  const filtered = all.filter((item) => {
    if (!person) return true
    const people = together(album, item)
    return (
      people.some((p) => p.id === person) &&
      (!withId || people.some((p) => p.id === withId))
    )
  })
  const groups: Part[] = chapters
    .filter((c) => !selected || c === selected)
    .map((chapter) => ({
      chapter,
      items: filtered.filter(
        (item) => (item.clip ?? item.photo).chapter_id === chapter.id,
      ),
    }))
  const unassigned = filtered.filter(
    (item) => !(item.clip ?? item.photo).chapter_id,
  )
  if (!selected && unassigned.length) groups.push({ items: unassigned })
  const messages =
    !selected && !person ? album.stories.filter((s) => !s.photo_id) : []
  const stops = groups.flatMap(({ chapter, items }) => [
    ...(chapter && (!person || items.length) ? [{ key: chapter.id }] : []),
    ...storyStops(album, items),
  ])
  stops.push(...messages.map((s) => ({ key: s.id })))
  const begin = (key?: string) => {
    if (!stops.length) return
    play({
      stops,
      at: Math.max(
        0,
        stops.findIndex((s) => s.key === key),
      ),
      playing: !key,
      back: location.hash || '#roles',
    })
    openTour()
  }
  return (
    <main className={'wrap chapters' + (work ? ' workplace' : '')}>
      <section className="farewell-intro">
        <div>
          {work ? (
            <div className="album-help">
              <button
                className="eyebrow album-role"
                onClick={() => show({ type: 'settings' })}
              >
                <LockKeyhole />
                <span>
                  <span className="role-privacy">Private · </span>
                  {album.access.authority === 'owner'
                    ? 'My albums'
                    : album.access.authority}
                </span>
              </button>
              {add && (
                <a
                  className="text-action farewell-guide"
                  aria-label="Farewell guide (PDF)"
                  href={scoped('/api/album/guide')}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <BookOpen />
                  <span>
                    <span>Farewell </span>guide
                  </span>
                </a>
              )}
            </div>
          ) : (
            <p className="eyebrow">Private family album</p>
          )}
          <h1>{album.title}</h1>
          {album.dedication && <p className="dedication">{album.dedication}</p>}
        </div>
        {(stops.length > 0 || (work && manage)) && (
          <div className="farewell-actions">
            {work && manage && (
              <button
                className="button primary"
                onClick={() => show({ type: 'invite' })}
              >
                <UserPlus />
                Invite someone
              </button>
            )}
            {stops.length > 0 && (
              <button
                className={work && manage ? 'text-action' : 'button primary'}
                onClick={() => begin()}
              >
                <Play />
                Play {selected ? 'this role' : 'the tour'}
              </button>
            )}
          </div>
        )}
      </section>
      <VoiceSearch album={album} show={show} />
      {manage && (
        <div className="chapter-actions">
          {work && (
            <details className="farewell-options">
              <summary>Organize farewell</summary>
              <div className="chapter-actions">
                <button
                  className="button"
                  onClick={() => show({ type: 'chapter' })}
                >
                  <Plus />
                  Add a role
                </button>
                <button
                  className="text-action"
                  onClick={() => show({ type: 'describe' })}
                >
                  Edit opening message <PenLine />
                </button>
              </div>
            </details>
          )}
          <button
            className="text-action download-album"
            onClick={() => show({ type: 'download' })}
          >
            <Download />
            Download album
          </button>
        </div>
      )}
      {!!chapters.length && (
        <div
          className="role-tabs"
          role="navigation"
          aria-label="Roles together"
        >
          <a aria-current={!selected ? 'page' : undefined} href="#roles">
            All years
          </a>
          {chapters.map((c) => (
            <a
              key={c.id}
              href={'#roles/' + c.id}
              aria-current={selected === c ? 'page' : undefined}
            >
              {c.title}
            </a>
          ))}
        </div>
      )}
      {album.people.length > 0 && all.length > 0 && (
        <div className="people-filters">
          <label>
            Memories of
            <select
              value={person}
              onChange={(e) => {
                choose(e.target.value)
                pair('')
              }}
            >
              <option value="">Everyone</option>
              {album.people.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {person && (
            <label>
              With
              <select value={withId} onChange={(e) => pair(e.target.value)}>
                <option value="">Anyone</option>
                {album.people
                  .filter((p) => p.id !== person)
                  .map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </div>
      )}
      {add && (
        <div className="chapter-actions">
          {/* Once there is a photo, people write under it with Add a memory. */}
          <RecordButton album={album} show={show} />
          {work && !album.photos.length && (
            <button
              className="button"
              onClick={() => show({ type: 'message' })}
            >
              <PenLine />
              Write a message
            </button>
          )}
          <button
            className="button"
            onClick={() => show({ type: 'new', chapter: selected?.id })}
          >
            <ImagePlus />
            Add a photo
          </button>
          {(work || !!album.people.length) && (
            <button
              className="button"
              onClick={() => show({ type: 'clip', chapter: selected?.id })}
            >
              <Film />
              Add audio or video
            </button>
          )}
        </div>
      )}
      {!groups.length && !messages.length && (
        <div className="empty">
          <h2>
            {person
              ? 'No shared memories yet'
              : work && manage
                ? 'Where did you first work together?'
                : 'No memories yet'}
          </h2>
          <p>
            {person
              ? 'Try a different person.'
              : work && manage
                ? 'Write a message or add a photo. Choose Organize farewell to group memories by team or year.'
                : add
                  ? work
                    ? 'Write a message or add a photo to start.'
                    : 'Record a story or add a photo to start.'
                  : 'New memories will appear here.'}
          </p>
        </div>
      )}
      {groups.map(({ chapter, items }) => (
        <section className="role-group" key={chapter?.id ?? 'other'}>
          {chapter ? (
            <header>
              <div>
                <p className="eyebrow">{chapter.period || 'Role'}</p>
                <h2>{chapter.title}</h2>
                {chapter.summary && (
                  <p className="chapter-text">{chapter.summary}</p>
                )}
              </div>
              {manage && (
                <ItemActions
                  show={show}
                  item="chapter"
                  id={chapter.id}
                  label={chapter.title}
                  edit={{ type: 'chapter', chapter }}
                />
              )}
            </header>
          ) : work && !chapters.length && items.length === 1 ? null : (
            <h2>
              {work
                ? chapters.length
                  ? 'Other memories'
                  : 'Team memories'
                : count(items.length, 'memory', 'memories')}
            </h2>
          )}
          {!items.length && (
            <p className="quiet">
              {person
                ? 'No matching memories in this role.'
                : 'No photos or recordings in this role yet.'}
            </p>
          )}
          {!!items.length && (
            <div className="moments">
              {items.map((item) => (
                <Tile
                  album={album}
                  show={show}
                  item={item}
                  key={(item.photo ?? item.clip).id}
                  watch={() => begin(storyStops(album, [item])[0].key)}
                />
              ))}
            </div>
          )}
        </section>
      ))}
      {!!messages.length && (
        <section className="role-group kept-messages">
          <h2>{work ? 'Messages' : 'Voice stories'}</h2>
          <div className="moments">
            {messages.map((story) => (
              <article className="moment" key={story.id}>
                <Message album={album} show={show} story={story} />
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
