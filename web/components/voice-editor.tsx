'use client'
import { useCallback, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import type { Album, Story, VoiceCue } from '@/lib/model'
import { activeCue, clockAt, credited, cueLabel } from '@/lib/voice-credits'
import { keeperOf } from '@/lib/visit-drafts'
import { Alert, Busy, Modal, Recording, useTask } from './common'
import type { Props } from './forms'
import StoryForm from './story-form'

// Move into the question, then back to where the person was.
function focusKeep(button: HTMLButtonElement | null) {
  const before = document.activeElement
  button?.focus()
  return () => {
    // The recorder accepts focus again once this update is on screen.
    queueMicrotask(() => {
      if (before instanceof HTMLElement && before.isConnected) before.focus()
    })
  }
}
// Closing the panel by accident must not end an hour-long visit.
export function RecordPanel(props: Props) {
  const [live, setLive] = useState(false)
  const [leaving, leave] = useState(false)
  const onLive = useCallback((next: boolean) => {
    setLive(next)
    if (!next) leave(false)
  }, [])
  const close = () => props.show(null)
  return (
    <Modal
      close={() => (live ? leave(!leaving) : close())}
      title="Record a story"
    >
      {live && leaving && (
        <div
          className="visit-leaving"
          role="alertdialog"
          aria-label="Still recording"
          aria-describedby="visit-leaving"
        >
          <p id="visit-leaving">
            Still recording. What’s saved so far stays on this device.
          </p>
          <button
            className="button"
            ref={focusKeep}
            onClick={() => leave(false)}
          >
            Keep recording
          </button>
          <button className="button red" onClick={close}>
            Stop and close
          </button>
        </div>
      )}
      <div inert={live && leaving}>
        <RecordStory {...props} onLive={onLive} />
      </div>
    </Modal>
  )
}

function RecordStory({
  album,
  show,
  save,
  notify,
  onLive,
}: Props & { onLive: (live: boolean) => void }) {
  const [subject, setSubject] = useState('')
  const { album: id, actor } = keeperOf(album)
  const visit = useMemo(
    () => ({ keeper: { album: id, actor }, onLive }),
    [id, actor, onLive],
  )
  return (
    <StoryForm
      voiceOnly
      visit={visit}
      mode="voice"
      submit="Share with album"
      afterName={
        <label>
          Who is it about? (optional)
          <input
            autoComplete="off"
            placeholder="A person or a nickname"
            maxLength={100}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </label>
      }
      onSave={async (values, file) => {
        await save({ type: 'voice', ...values, subject }, file)
        show(null)
        location.hash = '#roles'
        notify('Recording shared with ' + album.title)
      }}
    >
      <p>
        Everyone in <b>{album.title}</b> can hear what you share.
      </p>
    </StoryForm>
  )
}

function Credit({
  people,
  field,
  cue,
  change,
}: {
  people: Album['people']
  field: 'speaker' | 'subject'
  cue: VoiceCue
  change: (v: VoiceCue) => void
}) {
  const id = field === 'speaker' ? 'speaker_id' : 'subject_id'
  const label = field === 'speaker' ? 'Speaking' : 'About'
  return (
    <div className="voice-credit">
      {people.length > 0 && (
        <label>
          {label}
          <select
            value={cue[id] ?? ''}
            onChange={(e) => {
              const person = e.target.value
              change({
                ...cue,
                [id]: person || null,
                [field]: person ? '' : credited(cue, people)[field],
              })
            }}
          >
            <option value="">Type a name</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {!cue[id] && (
        <label>
          {people.length === 0 && label}
          <input
            aria-label={label + ' name'}
            required={field === 'speaker'}
            maxLength={100}
            value={cue[field]}
            placeholder={field === 'speaker' ? 'Speaker’s name' : 'Optional'}
            onChange={(e) => change({ ...cue, [field]: e.target.value })}
          />
        </label>
      )}
    </div>
  )
}

export function CreditEditor({
  album,
  story,
  show,
  save,
  notify,
}: Props & { story: Story }) {
  const voice = story.voice!
  const [cues, update] = useState(voice.cues)
  const [editing, edit] = useState(0)
  const [note, setNote] = useState(story.body)
  const [photo, setPhoto] = useState(story.photo_id)
  const [at, seek] = useState(0)
  const [listening, listen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const { run, busy, error, setError } = useTask()
  const cue = cues.find((c) => c.at_ms === editing)!
  const current = activeCue(cues, at)
  const stale =
    album.stories.find((s) => s.id === story.id)?.voice?.version !==
    voice.version
  const invalid = cues.find((c) => !c.speaker.trim() && !c.speaker_id)
  function go(ms: number) {
    const audio = container.current?.querySelector('audio')
    if (audio) {
      audio.pause()
      audio.currentTime = ms / 1000
    }
    seek(ms)
    edit(ms)
    setError('')
  }
  function mark() {
    const audio = container.current?.querySelector('audio')
    const ms = Math.floor((audio?.currentTime ?? 0) * 1000)
    if (
      !voice.duration_ms ||
      ms <= 0 ||
      ms >= voice.duration_ms ||
      cues.some((c) => c.at_ms === ms)
    )
      return
    const previous = activeCue(cues, ms)
    update(
      [...cues, { ...previous, at_ms: ms }].sort((a, b) => a.at_ms - b.at_ms),
    )
    go(ms)
  }
  function replace(changed: VoiceCue) {
    update(cues.map((c) => (c.at_ms === editing ? changed : c)))
  }
  return (
    <form
      className="stack voice-editor"
      onSubmit={(e) => {
        e.preventDefault()
        if (invalid) {
          go(invalid.at_ms)
          setError('Choose or type the speaker’s name.')
          return
        }
        void run(async () => {
          await save({
            type: 'credits',
            story: story.id,
            version: voice.version,
            photo,
            cues,
            body: note,
          })
          show(null)
          notify('Recording details saved')
        })
      }}
    >
      <div
        ref={container}
        onPlayCapture={() => listen(true)}
        onPauseCapture={() => listen(false)}
      >
        <Recording id={story.id} narrator={story.narrator} onTime={seek} />
        {voice.duration_ms !== null && (
          <button
            type="button"
            className="text-action"
            disabled={
              busy ||
              at >= voice.duration_ms ||
              (!listening && current.at_ms === at) ||
              cues.length >= 250
            }
            onClick={mark}
          >
            <Plus />
            Mark a change at {clockAt(at)}
          </button>
        )}
      </div>
      {cues.length > 1 && (
        <div className="voice-cue-list" role="group" aria-label="Passages">
          {cues.map((c) => (
            <button
              type="button"
              key={c.at_ms}
              aria-pressed={editing === c.at_ms}
              onClick={() => go(c.at_ms)}
            >
              <time>{clockAt(c.at_ms)}</time>{' '}
              {cueLabel(credited(c, album.people))}
            </button>
          ))}
        </div>
      )}
      <fieldset className="voice-fields" disabled={busy}>
        <legend>{editing ? 'From ' + clockAt(editing) : 'At the start'}</legend>
        <Credit
          people={album.people}
          field="speaker"
          cue={cue}
          change={replace}
        />
        <Credit
          people={album.people}
          field="subject"
          cue={cue}
          change={replace}
        />
        {!!editing && (
          <button
            type="button"
            className="text-action"
            onClick={() => {
              const remaining = cues.filter((c) => c.at_ms !== editing)
              update(remaining)
              go(activeCue(remaining, editing).at_ms)
            }}
          >
            Remove this change
          </button>
        )}
        {!!album.people.length && (
          <small>
            Choose a person to link them to the tree. A typed name stays
            separate.
          </small>
        )}
      </fieldset>
      {!!album.photos.length && (
        <label>
          Photo (optional)
          <select
            value={photo ?? ''}
            onChange={(e) => setPhoto(e.target.value || null)}
          >
            <option value="">Voice only</option>
            {album.photos.map((p) => (
              <option value={p.id} key={p.id}>
                {[p.title, p.taken].filter(Boolean).join(' · ')}
              </option>
            ))}
          </select>
          <small>Adding a picture leaves the face tags alone.</small>
        </label>
      )}
      <label>
        Note (optional)
        <textarea
          rows={2}
          value={note}
          maxLength={12000}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <Alert
        error={
          stale ? 'The recording changed. Reopen it before saving.' : error
        }
      />
      <button className="button primary" disabled={busy || stale}>
        {busy && <Busy />}Save recording details
      </button>
    </form>
  )
}
