'use client'
import { useState } from 'react'
import { AudioLines, Download, Pencil, Video, Check } from 'lucide-react'
import { clipLimit, audioLimit, type Clip, type Person } from '@/lib/model'
import { DeleteButton } from './contributions'
import { treeURL } from '@/lib/family'
import type { Controls } from './forms'
import { ChapterChoice } from './when'
import { type Save, Alert, Busy, ClipPlayer, useTask, scoped } from './common'

export function ClipCards({
  clips,
  album,
  show,
}: Controls & { clips: Clip[] }) {
  if (!clips.length) return null
  return (
    <section className="clip-list">
      <h2>Audio &amp; video</h2>
      <div className="cards">
        {clips.map((clip) => (
          <article className="story" key={clip.id}>
            <div className="row">
              <h3>{clip.title}</h3>
              <button
                className="icon"
                aria-label={'Edit tags for ' + clip.title}
                onClick={() => show({ type: 'clip', clip })}
              >
                <Pencil />
              </button>
            </div>
            <p className="quiet">
              {[
                clip.taken,
                clip.place,
                album.chapters.find((c) => c.id === clip.chapter_id)?.title,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <ClipPlayer clip={clip} />
            <div className="extra-actions">
              {album.people
                .filter((p) => clip.people.includes(p.id))
                .map((p) => (
                  <a
                    className="text-action"
                    key={p.id}
                    href={
                      album.kind === 'family'
                        ? treeURL(p.id)
                        : '#person/' + p.id
                    }
                  >
                    {p.name}
                  </a>
                ))}
              {album.kind === 'workplace' && (
                <DeleteButton
                  show={show}
                  item="clip"
                  id={clip.id}
                  label={clip.title}
                />
              )}
              <a
                className="icon"
                href={scoped('/api/media/clip/' + clip.id + '?download')}
                download
                aria-label={'Download ' + clip.title}
              >
                <Download />
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

export function ClipForm({
  album,
  show,
  clip,
  person,
  save,
  notify,
  chapter,
}: Controls & {
  chapter?: string
  clip?: Clip
  person?: Person
  save: Save
  notify: (s: string) => void
}) {
  const [checked, setChecked] = useState(
    clip?.people ?? (person ? [person.id] : []),
  )
  const [search, setSearch] = useState('')
  const { run, error, busy, setError } = useTask()
  const visible = album.people.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase().trim()),
  )
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const fields = new FormData(e.currentTarget)
        const file = fields.get('clip')
        const meta = {
          taken: String(fields.get('taken') || ''),
          place: String(fields.get('place') || ''),
          chapter_id: String(fields.get('chapter_id') || '') || null,
        }
        const title = String(fields.get('title') || '').trim()
        if (!title) return setError('Add a title.')
        if (
          (!checked.length && album.kind !== 'workplace') ||
          checked.length > 50
        )
          return setError('Choose between one and 50 people.')
        void run(async () => {
          if (clip)
            await save({
              type: 'editClip',
              clip: clip.id,
              title,
              people: checked,
              ...meta,
            })
          else {
            if (!(file instanceof File) || !file.size)
              throw new Error('Choose an audio or video file.')
            if (
              file.size > clipLimit ||
              (file.type.startsWith('audio/') && file.size > audioLimit)
            )
              throw new Error(
                'Choose audio up to 12 MB or a video up to 16 MB.',
              )
            await save({ type: 'clip', title, people: checked, ...meta }, file)
          }
          show(null)
          notify(clip ? 'Clip updated' : 'Clip saved to the album')
        })
      }}
    >
      {clip ? (
        <ClipPlayer clip={clip} />
      ) : (
        <>
          <label>
            Audio or video file
            <input
              type="file"
              name="clip"
              required
              accept="audio/*,video/mp4,video/webm,.m4a,.mp4,.webm"
            />
          </label>
          <small>
            MP4 or WebM video up to 16 MB. Audio up to 12 MB. The original file
            stays private.
          </small>
        </>
      )}
      <label>
        Clip title
        <input
          name="title"
          required
          maxLength={120}
          defaultValue={clip?.title}
          placeholder={
            album.kind === 'workplace'
              ? 'A message from our team'
              : 'A song from our kitchen'
          }
        />
      </label>
      <div className="pair">
        <label>
          When
          <input name="taken" maxLength={64} defaultValue={clip?.taken} />
        </label>
        <label>
          Where
          <input name="place" maxLength={120} defaultValue={clip?.place} />
        </label>
      </div>
      <ChapterChoice album={album} value={clip?.chapter_id ?? chapter} />
      {!!album.people.length && (
        <div>
          <label>
            Tag people ({checked.length})
            {album.people.length > 6 && (
              <input
                type="search"
                placeholder="Find a name"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            )}
          </label>
          <div className="clip-people">
            {visible.map((p) => (
              <label key={p.id}>
                <input
                  type="checkbox"
                  checked={checked.includes(p.id)}
                  onChange={(e) =>
                    setChecked(
                      e.target.checked
                        ? [...checked, p.id]
                        : checked.filter((id) => id !== p.id),
                    )
                  }
                />
                {p.name}
              </label>
            ))}
            {!visible.length && <p className="quiet">No matching names.</p>}
          </div>
        </div>
      )}
      <Alert error={error} />
      <button className="button primary" disabled={busy}>
        {busy ? (
          <Busy />
        ) : clip ? (
          <Check />
        ) : (
          <>
            <AudioLines />
            <Video />
          </>
        )}
        {busy ? 'Saving…' : clip ? 'Save changes' : 'Save clip'}
      </button>
    </form>
  )
}
