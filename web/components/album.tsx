'use client'
/* eslint-disable @next/next/no-img-element -- Private media must be served with an owner cookie. */
import { useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Images,
  ImagePlus,
  Info,
  Link2,
  MapPin,
  Maximize2,
  MessageCircleQuestion,
  Mic,
  PenLine,
  Pencil,
  Plus,
  ScanFace,
  Search,
  Send,
  UserRound,
  UsersRound,
  AudioLines,
  MessageCircleReply,
  Network,
  Film,
} from 'lucide-react'
import { treeURL, initials } from '@/lib/family'
import { FactActions } from './photo-changes'
import { shownDetail } from '@/lib/shared-facts'
import { appearances } from '@/lib/face-review'
import { ClipCards } from './clips'
import { RecordButton, VoicePlayer, VoiceSearch } from './voices'
import { passages } from '@/lib/voice-credits'
import { DeleteButton, ItemActions, messageLabel } from './contributions'
import {
  type Album,
  type Photo,
  type Person,
  type Story,
  type Question,
} from '@/lib/model'
import {
  preview,
  scoped,
  Recording,
  Portrait,
  count,
  formatDate,
  faceName,
  markersFor,
} from './common'
import type { Controls } from './forms'

function photoBy(album: Album, id: string) {
  return album.photos.find((p) => p.id === id)!
}
function tagBy(album: Album, id: string | null) {
  return album.markers.find((m) => m.id === id)
}
function forPerson(album: Album, person: Person) {
  const tags = appearances(album, person.id)
  const has = (s: Story | Question) => tags.some((m) => m.id === s.marker_id)
  return {
    tags,
    photos: album.photos.filter((p) => tags.some((m) => m.photo_id === p.id)),
    stories: album.stories.filter(
      (s) =>
        has(s) ||
        s.voice?.cues.some(
          (c) => c.speaker_id === person.id || c.subject_id === person.id,
        ),
    ),
    questions: album.questions.filter(has),
  }
}
export const photoURL = (p: Photo) => '#photo/' + p.id
const personURL = (p: Person) => '#person/' + p.id
function Back({ people = false }: { people?: boolean }) {
  return (
    <a className="back" href={people ? '#people' : '#photos'}>
      <ArrowLeft />
      {people ? 'All people' : 'All photos'}
    </a>
  )
}

function Print({
  album,
  show,
  photo,
  highlight,
}: { photo: Photo; highlight?: string } & Controls) {
  const [tags, setTags] = useState(false)
  const markers = markersFor(album, photo)
  const names = [
    ...new Set(markers.map((m) => faceName(album, m)).filter(Boolean)),
  ]
  const inscription =
    names.length && names.length <= 3
      ? names.join(', ')
      : [
          shownDetail(photo, 'place'),
          shownDetail(photo, 'taken').replace(/^circa /i, 'c. '),
        ]
          .filter(Boolean)
          .join(', ')
  const [selected, select] = useState('')
  const focus = highlight || selected
  return (
    <div className="left-page">
      <div className="print-area">
        <div
          className="paper-print"
          style={{
            maxWidth:
              'min(100%, ' +
              Math.round((64 * photo.width) / photo.height) +
              'svh)',
          }}
        >
          <div className="tape" />
          <div className="photo-surface">
            <button
              className="image-button"
              aria-label="Enlarge photo"
              onClick={() => show({ type: 'full', photo })}
            >
              <img
                src={preview(photo)}
                alt={photo.title}
                width={photo.width}
                height={photo.height}
                fetchPriority="high"
                draggable={false}
              />
            </button>
            {markers.map((m, i) => {
              const name = faceName(album, m) || 'Person ' + (i + 1)
              const visible = tags || focus === m.id
              return (
                <button
                  key={m.id}
                  className={
                    'pin' +
                    (visible ? ' visible' : '') +
                    (focus === m.id ? ' highlight' : '')
                  }
                  aria-label={'Tag ' + name}
                  title={name}
                  onMouseEnter={() => select(m.id)}
                  onMouseLeave={() => select('')}
                  onFocus={() => select(m.id)}
                  onBlur={() => select('')}
                  onClick={() => show({ type: 'tag', photo, tag: m })}
                  style={{ top: m.y * 100 + '%', left: m.x * 100 + '%' }}
                >
                  <span>{name}</span>
                </button>
              )
            })}
          </div>
          <div className="hand" aria-hidden="true">
            {inscription}
          </div>
        </div>
      </div>
      <div className="under-print">
        <button
          className="text-action"
          onClick={() => show({ type: 'about', photo })}
        >
          <Info /> Photo details
        </button>
        <div className="tools">
          {markers.length > 0 && (
            <button
              className="icon"
              title={tags ? 'Hide tags' : 'Show tags'}
              aria-label={tags ? 'Hide tags' : 'Show tags'}
              aria-pressed={tags}
              onClick={() => setTags(!tags)}
            >
              <ScanFace />
            </button>
          )}
          <a
            href={scoped('/api/export/' + photo.id)}
            className="icon"
            title="Download photo and stories"
            aria-label="Download photo and stories"
            download
          >
            <Download />
          </a>
          <button
            className="icon"
            title="Full size"
            aria-label="Full size"
            onClick={() => show({ type: 'full', photo })}
          >
            <Maximize2 />
          </button>
        </div>
      </div>
    </div>
  )
}

function Faces({
  photo,
  focus,
  album,
  show,
}: { photo: Photo; focus: (s: string) => void } & Controls) {
  const list = markersFor(album, photo)
  const hasNames = list.some((m) => m.person_id)
  const complete = list.length > 0 && list.every((m) => m.person_id)
  return (
    <section className="faces">
      <div className="row">
        <h2>{complete ? 'People in this photo' : 'Who’s in this photo?'}</h2>
        <button
          className="text-action accent"
          onClick={() => show({ type: 'tag', photo })}
        >
          <Plus />
          Tag someone
        </button>
      </div>
      {list.length > 0 ? (
        <>
          <div className="faces-list">
            {list.map((m, i) => {
              const name = faceName(album, m)
              return (
                <button
                  key={m.id}
                  className="face-button"
                  aria-label={name ? 'Edit ' + name : 'Name person ' + (i + 1)}
                  title={name ?? 'Add a name'}
                  onFocus={() => focus(m.id)}
                  onBlur={() => focus('')}
                  onMouseEnter={() => focus(m.id)}
                  onMouseLeave={() => focus('')}
                  onClick={() => show({ type: 'tag', photo, tag: m })}
                >
                  <Portrait photo={photo} marker={m} />
                  {!name && <span className="badge">?</span>}
                  {hasNames && (
                    <span className="face-label">{name || 'Name'}</span>
                  )}
                </button>
              )
            })}
          </div>
          {complete ? (
            <p className="hint">
              Choose a person to see their stories or edit their name.
            </p>
          ) : (
            <p className="hint">
              Select a face to add a name or ask about them.
            </p>
          )}
        </>
      ) : (
        <p className="hint">
          Place a circle on someone to start collecting their stories.
        </p>
      )}
    </section>
  )
}

function Prompt({ show, photo, album }: Controls & { photo: Photo }) {
  return (
    <section className="prompt">
      <h2>What do you remember?</h2>
      <div className="tell-actions">
        <button
          className="button primary"
          onClick={() => show({ type: 'story', mode: 'voice', photo })}
        >
          <Mic />
          Record a story
        </button>
        <button
          className="button"
          onClick={() => show({ type: 'story', mode: 'write', photo })}
        >
          <PenLine />
          Write a story
        </button>
      </div>
      <button className="ask" onClick={() => show({ type: 'ask', photo })}>
        <Send />
        {album.kind === 'family' ? 'Ask a relative' : 'Ask a colleague'}{' '}
        <ArrowUpRight />
      </button>
    </section>
  )
}

export function PhotoView({ photo, ...controls }: Controls & { photo: Photo }) {
  const { album, show } = controls
  const [highlight, focus] = useState('')
  const { photos } = album
  const index = photos.indexOf(photo)
  const stories = album.stories.filter((s) => s.photo_id === photo.id)
  const questions = album.questions.filter((q) => q.photo_id === photo.id)
  const related = album.people.filter((person) =>
    album.markers.some(
      (m) => m.person_id === person.id && m.photo_id === photo.id,
    ),
  )
  return (
    <main className="wrap photo-page">
      <div className="above">
        <Back />
        {photos.length > 1 && (
          <div className="pagination">
            <a
              className="icon"
              href={photoURL(
                photos[(index + photos.length - 1) % photos.length],
              )}
              aria-label="Previous photo"
            >
              <ChevronLeft />
            </a>
            <span>
              {index + 1} of {photos.length}
            </span>
            <a
              className="icon"
              href={photoURL(photos[(index + 1) % photos.length])}
              aria-label="Next photo"
            >
              <ChevronRight />
            </a>
          </div>
        )}
      </div>
      <article className="spread">
        <Print {...controls} photo={photo} highlight={highlight} />
        <div className="right-page">
          <div className="entry">
            <div className="row eyebrow">
              {shownDetail(photo, 'taken') ? (
                <span>
                  <CalendarDays />
                  {shownDetail(photo, 'taken')}
                </span>
              ) : (
                <span>
                  {album.kind === 'family'
                    ? 'Family photograph'
                    : 'Team photograph'}
                </span>
              )}
              <button
                className="icon edit"
                onClick={() => show({ type: 'edit', photo })}
                aria-label="Edit photo details"
                title="Edit photo details"
              >
                <Pencil />
              </button>
            </div>
            <h1>{shownDetail(photo, 'title')}</h1>
            {photo.chapter_id && (
              <a href={'#roles/' + photo.chapter_id} className="text-action">
                {album.chapters.find((c) => c.id === photo.chapter_id)?.title}
                <ArrowUpRight />
              </a>
            )}
            {shownDetail(photo, 'place') && (
              <p className="place">
                <MapPin />
                {shownDetail(photo, 'place')}
              </p>
            )}
            {album.kind === 'family' && (
              <FactActions album={album} photo={photo} show={show} />
            )}
          </div>
          <Faces {...controls} photo={photo} focus={focus} />
          <Prompt {...controls} photo={photo} />
        </div>
      </article>
      {related.length > 0 && (
        <div className="related">
          <span className="eyebrow">People</span>
          {related.map((p) => (
            <a key={p.id} href={personURL(p)} className="text-action">
              {p.name}
              <ArrowUpRight />
            </a>
          ))}
          {album.kind === 'family' && (
            <a className="text-action accent" href={treeURL(related[0].id)}>
              <Network />
              Family tree
            </a>
          )}
        </div>
      )}
      <Memories
        {...controls}
        stories={stories}
        questions={questions}
        photo={photo}
      />
    </main>
  )
}

function StoryCard({
  album,
  show,
  story,
  single,
}: Controls & { story: Story; single: boolean }) {
  const photo = story.photo_id ? photoBy(album, story.photo_id) : undefined
  const tag = tagBy(album, story.marker_id)
  const question = album.questions.find((q) => q.id === story.question_id)
  const who = album.people.find((p) => p.id === tag?.person_id)
  return (
    <article className="story">
      <div className="row">
        <div>
          {!(album.kind === 'family' && story.audio_mime) && (
            <div className="narrator">
              {story.audio_mime ? <AudioLines /> : <PenLine />}
              {story.narrator}
            </div>
          )}
          <span className="fine">{formatDate(story.created_at)}</span>
        </div>
        <button
          className="icon"
          aria-label={story.voice ? 'Speakers and photo' : 'Edit story'}
          onClick={() =>
            show(
              story.voice
                ? { type: 'credits', story }
                : photo && album.kind === 'family'
                  ? { type: 'story', editing: story, photo, tag, question }
                  : { type: 'editStory', story },
            )
          }
        >
          <Pencil />
        </button>
      </div>
      {question && <h3>{question.prompt}</h3>}
      {story.audio_mime &&
        (album.kind === 'family' ? (
          <VoicePlayer album={album} story={story} />
        ) : (
          <Recording id={story.id} narrator={story.narrator} />
        ))}
      {story.body && <p className="story-body">{story.body}</p>}
      {album.kind === 'workplace' && (
        <DeleteButton
          show={show}
          item="story"
          id={story.id}
          label={messageLabel(story)}
        />
      )}
      {photo && (!single || tag) && (
        <div className="extra-actions">
          {!single && (
            <a href={photoURL(photo)} className="text-action">
              <img className="tiny" src={preview(photo, true)} alt="" />
              {photo.title}
            </a>
          )}
          {who ? (
            <a href={personURL(who)} className="text-action">
              <UserRound />
              {who.name}
            </a>
          ) : tag ? (
            <button
              className="text-action"
              onClick={() => show({ type: 'tag', photo, tag })}
            >
              <Portrait photo={photo} marker={tag} />
              Add name
            </button>
          ) : null}
        </div>
      )}
    </article>
  )
}
function QuestionCard({
  album,
  show,
  q,
  single,
}: Controls & { q: Question; single: boolean }) {
  const photo = photoBy(album, q.photo_id)
  const tag = tagBy(album, q.marker_id)
  const shared = q.expires_at && new Date(q.expires_at) > new Date()
  const answers = album.stories.filter((s) => s.question_id === q.id).length
  return (
    <article className="story question">
      <div className="asked">
        {tag ? (
          <Portrait photo={photo} marker={tag} />
        ) : (
          <MessageCircleQuestion />
        )}
        <div>
          <div className="eyebrow">
            {faceName(album, tag) ?? (tag ? 'Unnamed person' : 'Whole photo')}
          </div>
          <h3>{q.prompt}</h3>
        </div>
      </div>
      {!single && (
        <a className="text-action" href={photoURL(photo)}>
          {photo.title}
          <ArrowUpRight />
        </a>
      )}
      <div className="extra-actions">
        <button
          className="text-action"
          onClick={() => show({ type: 'story', photo, tag, question: q })}
        >
          <MessageCircleReply />
          {answers ? 'Add another answer' : 'Answer'}
        </button>
        <button
          className="text-action"
          onClick={() => show({ type: 'link', question: q })}
        >
          <Link2 />
          {shared ? 'Manage link' : 'Invite an answer'}
        </button>
        {album.kind === 'workplace' && (
          <ItemActions
            show={show}
            item="question"
            id={q.id}
            label={q.prompt}
            edit={{ type: 'editQuestion', question: q }}
          />
        )}
        {answers > 0 && (
          <span className="fine">
            <Check />
            {count(answers, 'answer')}
          </span>
        )}
      </div>
    </article>
  )
}
function Memories({
  stories,
  questions,
  photo,
  ...props
}: Controls & { stories: Story[]; questions: Question[]; photo?: Photo }) {
  const pending = questions.filter(
    (q) => !stories.some((s) => s.question_id === q.id) || q.expires_at,
  )
  if (!stories.length && !questions.length && photo) return null
  return (
    <section className="memories">
      {pending.length > 0 && (
        <>
          <h2>Open questions</h2>
          <div className="cards">
            {pending.map((q) => (
              <QuestionCard {...props} key={q.id} q={q} single={!!photo} />
            ))}
          </div>
        </>
      )}
      {stories.length > 0 && (
        <>
          <h2>
            {photo ? 'Stories behind the photo' : 'Stories'}{' '}
            <span>{stories.length}</span>
          </h2>
          <div className="cards">
            {stories.map((story) => (
              <StoryCard
                key={story.id}
                story={story}
                single={!!photo}
                {...props}
              />
            ))}
          </div>
        </>
      )}
      {pending.length < questions.length && (
        <details>
          <summary>
            Answered questions ({questions.length - pending.length})
          </summary>
          <div className="cards">
            {questions
              .filter((q) => !pending.includes(q))
              .map((q) => (
                <QuestionCard {...props} key={q.id} q={q} single={!!photo} />
              ))}
          </div>
        </details>
      )}
    </section>
  )
}
function Grid({ album, photos }: { album: Album; photos: Photo[] }) {
  return (
    <div className="gallery">
      {photos.map((p) => {
        const total = album.stories.filter((s) => s.photo_id === p.id).length
        return (
          <a key={p.id} href={photoURL(p)} className="photo-link">
            <div className="thumbnail">
              <img loading="lazy" src={preview(p, true)} alt={p.title} />
            </div>
            <h3>{shownDetail(p, 'title')}</h3>
            <small>
              {[shownDetail(p, 'taken'), shownDetail(p, 'place')]
                .filter(Boolean)
                .join(' · ')}
            </small>
            {total > 0 && (
              <small className="highlight-text">
                {count(total, 'story', 'stories')}
              </small>
            )}
          </a>
        )
      })}
    </div>
  )
}
export function PersonView({
  person,
  ...props
}: Controls & { person: Person }) {
  const { album, show } = props
  const { photos, tags, stories, questions } = forPerson(album, person)
  const clips = album.clips.filter((clip) => clip.people.includes(person.id))
  return (
    <main className="wrap collection">
      <Back people />
      <div className="person-header">
        {tags.length > 0 && (
          <Portrait photo={photoBy(album, tags[0].photo_id)} marker={tags[0]} />
        )}
        <div>
          <h1>
            {person.name}{' '}
            <button
              className="icon"
              title="Edit name"
              aria-label="Edit name"
              onClick={() => show({ type: 'rename', person })}
            >
              <Pencil />
            </button>
          </h1>
          <small>
            {count(photos.length, 'photo')} ·{' '}
            {count(stories.length, 'story', 'stories')}
          </small>
          {album.kind === 'workplace' && (
            <DeleteButton
              show={show}
              item="person"
              id={person.id}
              label={person.name}
            />
          )}
        </div>
      </div>
      <div className="extra-actions">
        {album.faceReview && tags.length > 0 && (
          <button
            className="button"
            onClick={() => show({ type: 'faces', marker: tags[0].id })}
          >
            <ScanFace />
            Review faces
          </button>
        )}
        {album.kind === 'family' && (
          <a className="button" href={treeURL(person.id)}>
            <Network />
            View in family tree
          </a>
        )}
        <button
          className="button"
          onClick={() => show({ type: 'clip', person })}
        >
          <Film />
          Add audio or video
        </button>
        {photos.length > 0 ? (
          <>
            <button
              className="button primary"
              onClick={() =>
                show({
                  type: 'story',
                  photo: photos[0],
                  tag: tags.find((t) => t.photo_id === photos[0].id),
                  mode: 'voice',
                })
              }
            >
              <Mic />
              Tell a story
            </button>
            <button
              className="button"
              onClick={() =>
                show({
                  type: 'ask',
                  photo: photos[0],
                  tag: tags.find((t) => t.photo_id === photos[0].id),
                })
              }
            >
              <Send />
              {album.kind === 'family' ? 'Ask a relative' : 'Ask a colleague'}
            </button>
          </>
        ) : (
          <a className="button" href="#photos">
            Find a photo to tag
          </a>
        )}
      </div>
      <ClipCards {...props} clips={clips} />
      <Memories {...props} stories={stories} questions={questions} />
      <h2>Photos</h2>
      <Grid photos={photos} album={album} />
    </main>
  )
}
export function Collection({
  screen,
  ...props
}: Controls & { screen: 'photos' | 'people' | 'stories' }) {
  const { album, show } = props
  const [term, search] = useState('')
  const matches = (...s: (string | undefined)[]) =>
    s.join(' ').toLowerCase().includes(term.trim().toLowerCase())
  const photos = album.photos.filter((p) =>
    matches(
      p.title,
      p.caption,
      p.place,
      p.taken,
      album.chapters.find((c) => c.id === p.chapter_id)?.title,
      ...markersFor(album, p).map((m) => faceName(album, m)),
    ),
  )
  const named = album.people.filter((p) => matches(p.name))
  const clips = album.clips.filter((c) =>
    matches(
      c.title,
      c.taken,
      c.place,
      album.chapters.find((r) => r.id === c.chapter_id)?.title,
      ...album.people.filter((p) => c.people.includes(p.id)).map((p) => p.name),
    ),
  )
  const others = album.markers.filter(
    (m) => !m.person_id && matches(photoBy(album, m.photo_id)?.title),
  )
  const contains = (s: Story | Question) =>
    matches(
      ...('voice' in s && s.voice
        ? passages(album, s).flatMap((c) => [c.speaker, c.subject])
        : []),
      'body' in s ? s.body : s.prompt,
      'body' in s ? s.narrator : undefined,
      s.photo_id ? photoBy(album, s.photo_id)?.title : undefined,
      faceName(album, tagBy(album, s.marker_id)),
      'question_id' in s
        ? album.questions.find((q) => q.id === s.question_id)?.prompt
        : undefined,
    )
  const stories = album.stories.filter(contains)
  const questions = album.questions.filter(contains)
  const available =
    screen === 'photos'
      ? photos.length
      : screen === 'people'
        ? named.length + others.length
        : stories.length + questions.length + clips.length
  const title = {
    photos: 'All photos',
    people: 'People',
    stories: 'Stories & questions',
  }[screen]
  return (
    <main className="wrap collection">
      <div className="collection-heading">
        <div>
          <div className="eyebrow">{album.title}</div>
          <h1>{title}</h1>
        </div>
        {(!!album.photos.length ||
          !!album.people.length ||
          (screen === 'stories' && !!album.stories.length)) && (
          <label className="search">
            <Search />
            <input
              type="search"
              value={term}
              aria-label={'Search ' + screen}
              placeholder={'Search ' + screen}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        )}
      </div>
      {screen === 'stories' && <VoiceSearch {...props} />}
      {(screen === 'stories' || screen === 'photos') && (
        <RecordButton {...props} />
      )}
      {screen === 'people' && album.kind === 'workplace' && (
        <button
          className="button view-tree"
          onClick={() => show({ type: 'person' })}
        >
          <Plus />
          Add a person
        </button>
      )}
      {screen === 'people' && album.kind === 'family' && (
        <a className="button view-tree" href="#tree">
          <Network />
          Explore family tree
        </a>
      )}
      {screen === 'people' && album.faceReview?.undo && (
        <button
          className="button view-tree"
          onClick={() =>
            show({ type: 'faces', marker: album.faceReview!.undo!.marker })
          }
        >
          <ScanFace /> Review last face change
        </button>
      )}
      {screen === 'stories' &&
        (album.kind === 'workplace' || !!album.people.length) && (
          <button className="button" onClick={() => show({ type: 'clip' })}>
            <Film />
            Add audio or video
          </button>
        )}
      {!available ? (
        <div className="empty">
          {term ? (
            <>
              <Search />
              <h2>No matches</h2>
              <button className="text-action" onClick={() => search('')}>
                Clear search
              </button>
            </>
          ) : screen === 'stories' && album.kind === 'family' ? (
            <>
              <Mic />
              <h2>Whose voice would you like to keep?</h2>
              <p>Record now and add a photo whenever you like.</p>
            </>
          ) : !album.photos.length ? (
            <>
              <Images />
              <h2>Start with one photo.</h2>
              <button
                className="button primary"
                onClick={() => show({ type: 'new' })}
              >
                <ImagePlus />
                Add a photo
              </button>
            </>
          ) : screen === 'people' ? (
            <>
              <UsersRound />
              <h2>Who was there?</h2>
              <p>Open a photo and choose “Tag someone” to add a person.</p>
              <a className="button" href="#photos">
                Find a photo
              </a>
            </>
          ) : (
            <>
              <MessageCircleQuestion />
              <h2>What would you like to ask?</h2>
              <p>
                Choose a photo to record a story or invite someone to answer.
              </p>
              <a className="button" href="#photos">
                Choose a photo
              </a>
            </>
          )}
        </div>
      ) : screen === 'photos' ? (
        <Grid photos={photos} album={album} />
      ) : screen === 'people' ? (
        <>
          <div className="people">
            {named.map((p) => {
              const { tags, stories, photos } = forPerson(album, p)
              return (
                <a key={p.id} href={personURL(p)}>
                  {tags.length ? (
                    <Portrait
                      photo={photoBy(album, tags[0].photo_id)}
                      marker={tags[0]}
                    />
                  ) : (
                    <span className="portrait monogram" aria-hidden="true">
                      {initials(p.name)}
                    </span>
                  )}
                  <h3>{p.name}</h3>
                  <small>
                    {count(photos.length, 'photo')} ·{' '}
                    {count(stories.length, 'story', 'stories')}
                  </small>
                </a>
              )
            })}
          </div>
          {!!others.length && (
            <>
              <h2>Can you name them?</h2>
              <div className="people">
                {others.map((m, i) => {
                  const photo = photoBy(album, m.photo_id)
                  return (
                    <button
                      key={m.id}
                      onClick={() => show({ type: 'tag', photo, tag: m })}
                      aria-label={
                        'Name person ' + (i + 1) + ' in ' + photo.title
                      }
                    >
                      <Portrait photo={photo} marker={m} />
                      <b>
                        <Plus /> Add name
                      </b>
                      <small>{photo.title}</small>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <ClipCards {...props} clips={clips} />
          <Memories {...props} stories={stories} questions={questions} />
        </>
      )}
    </main>
  )
}
