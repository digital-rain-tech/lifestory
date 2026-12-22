'use client'
/* eslint-disable @next/next/no-img-element -- All photos and temporary previews are private. */
import { useState, useEffect, useRef } from 'react'
import {
  Check,
  ImagePlus,
  Trash2,
  Copy,
  Link as LinkIcon,
  Unlink,
  MessageCircleQuestion,
  ArrowUpRight,
  Download,
  LogOut,
  LockKeyhole,
  ScanFace,
} from 'lucide-react'
import {
  imageLimit,
  copyTypes,
  copyNames,
  type Chapter,
  type Photo,
  type Album,
  type Marker,
  type Story,
  type Question,
  type Person,
  type Clip,
} from '@/lib/model'
import { corrections } from '@/lib/shared-facts'
import { PhotoChanges } from './photo-changes'
import { treeURL } from '@/lib/family'
import { ClipForm } from './clips'
import { FarewellDownload } from './farewell-download'
import { ChapterChoice } from './when'
import { LocalLinkNote, useLocalLinks } from './common'
import {
  AlbumAccess,
  AlbumForm,
  ChapterForm,
  MemberForm,
  PersonForm,
} from './access'
import {
  Modal,
  type Save,
  Alert,
  Busy,
  useTask,
  preview,
  scoped,
  faceName,
  Portrait,
  markersFor,
  formatDate,
} from './common'
import StoryForm from './story-form'
import FaceReview from './face-review'
import { CreditEditor, RecordPanel } from './voice-editor'
import { LeavingVisits } from './visit-recorder'
import {
  ConfirmDelete,
  DeleteButton,
  EditQuestion,
  type Removal,
} from './contributions'

export type Panel =
  | Removal
  | { type: 'editStory'; story: Story }
  | { type: 'message' }
  | { type: 'voice' }
  | { type: 'credits'; story: Story }
  | { type: 'editQuestion'; question: Question }
  | { type: 'new'; chapter?: string }
  | {
      type:
        'settings' | 'newAlbum' | 'describe' | 'invite' | 'person' | 'download'
    }
  | { type: 'chapter'; chapter?: Chapter }
  | { type: 'edit' | 'full' | 'about' | 'history'; photo: Photo }
  | { type: 'tag'; photo: Photo; tag?: Marker }
  | { type: 'faces'; marker: string }
  | {
      type: 'story'
      photo: Photo
      tag?: Marker
      question?: Question
      mode?: 'voice' | 'write'
      editing?: Story
    }
  | { type: 'ask'; photo: Photo; tag?: Marker }
  | { type: 'link'; question: Question }
  | { type: 'rename'; person: Person }
  | { type: 'clip'; clip?: Clip; person?: Person; chapter?: string }
export type Show = (panel: Panel | null) => void
export type Controls = { album: Album; show: Show }
export type Props = Controls & { save: Save; notify: (s: string) => void }
const done = (label: string, busy: boolean) => (
  <button className="button primary" disabled={busy}>
    {busy ? <Busy /> : <Check />}
    {busy ? 'Saving…' : label}
  </button>
)
function LocalPhoto({ file }: { file: File }) {
  const ref = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const src = URL.createObjectURL(file)
    ref.current!.src = src
    return () => URL.revokeObjectURL(src)
  }, [file])
  return <img ref={ref} alt="Selected photo" />
}
function EditPhoto({
  photo,
  album,
  save,
  notify,
  show,
  chapter,
}: Props & { photo?: Photo; chapter?: string }) {
  const [format, setFormat] = useState<Photo['format']>(
    photo?.format ?? 'unknown',
  )
  const { run, error, busy, setError } = useTask()
  const [file, setFile] = useState<File | null>(null)
  const shared = !!photo && album.kind === 'family'
  const detailsOnly = shared && album.access.authority === 'contributor'
  return (
    <form
      className={shared ? 'stack shared-form' : 'stack'}
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        const value = (k: string) => String(f.get(k) || '').trim()
        const details = {
          title: value('title'),
          format,
          digitized: value('digitized'),
          chapter_id: value('chapter_id') || null,
          place: value('place'),
          taken: value('taken'),
          caption: value('caption'),
        }
        if (!photo && !file) {
          setError('Choose a photo to start.')
          return
        }
        if (!details.title) {
          setError('Give the photo a title.')
          return
        }
        void run(async () => {
          if (photo && shared) {
            const edits = corrections(photo, details)
            if (f.has('alternative'))
              for (const edit of edits) edit.kind = 'alternative'
            const before = {
              format: photo.format,
              digitized: photo.digitized,
              caption: photo.caption,
            }
            const after = {
              format,
              digitized: details.digitized,
              caption: details.caption,
            }
            const copy =
              !detailsOnly &&
              (before.format !== format ||
                before.digitized !== after.digitized ||
                before.caption !== after.caption)
                ? { before, after }
                : undefined
            if (!edits.length && !copy) return show(null)
            const result = await save({
              type: 'facts',
              photo: photo.id,
              edits,
              copy,
            })
            if (result.conflict) {
              show({ type: 'history', photo })
            } else {
              show(null)
              notify('Photo details saved')
            }
            return
          }
          const { id, duplicate } = await save(
            photo
              ? { type: 'edit', photo: photo.id, details }
              : { type: 'add', details },
            file,
          )
          show(null)
          if (
            album.kind === 'family' ||
            (!photo && album.access.authority !== 'contributor')
          )
            location.hash = 'photo/' + id
          notify(
            duplicate
              ? 'You already have this photo. Its details are unchanged.'
              : photo
                ? 'Photo details updated'
                : 'Photo added',
          )
        })
      }}
    >
      {!photo && (
        <label className="upload">
          {file ? (
            <>
              <LocalPhoto file={file} />
              <span>Choose another photo</span>
            </>
          ) : (
            <>
              <ImagePlus />
              <strong>Choose a photo</strong>
              <small>JPEG, WebP or PNG up to 16 MB</small>
            </>
          )}
          <input
            type="file"
            aria-label="Choose a photo"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const img = e.target.files?.[0]
              if (!img) return
              if (
                img.size > imageLimit ||
                !['image/jpeg', 'image/webp', 'image/png'].includes(img.type)
              ) {
                setError(
                  album.kind === 'workplace' &&
                    (img.type === 'image/heic' || /\.hei[cf]$/i.test(img.name))
                    ? 'Export this photo as a JPEG on your phone, then choose the JPEG.'
                    : 'Choose a JPEG, WebP or PNG up to 16 MB.',
                )
                setFile(null)
                e.target.value = ''
                return
              }
              setFile(img)
              setError('')
            }}
          />
        </label>
      )}
      {shared && (
        <p>
          Everyone in the album can see these changes. You can undo them in
          Changes.
        </p>
      )}
      <label>
        Photo title
        <input
          name="title"
          required
          maxLength={120}
          defaultValue={photo?.title}
          placeholder={
            album.kind === 'workplace'
              ? 'Our first team lunch'
              : 'Sunday dinner'
          }
        />
      </label>
      <div className="pair">
        <label>
          Where
          <input
            name="place"
            maxLength={120}
            defaultValue={photo?.place}
            placeholder="Hong Kong"
          />
        </label>
        <label>
          When
          <input
            name="taken"
            maxLength={64}
            defaultValue={photo?.taken}
            placeholder="Summer 1982"
          />
        </label>
      </div>
      {shared && (
        <label className="offer-alternative">
          <input type="checkbox" name="alternative" />
          Keep my version alongside the original
        </label>
      )}
      {!detailsOnly && (
        <>
          <label>
            <span>Photo type</span>
            <select
              name="format"
              value={format}
              onChange={(e) => setFormat(e.target.value as Photo['format'])}
            >
              {copyTypes.map((x) => (
                <option key={x} value={x}>
                  {copyNames[x]}
                </option>
              ))}
            </select>
          </label>
          {(format === 'scan' || format === 'rephoto') && (
            <label>
              Copied or scanned on
              <input
                name="digitized"
                maxLength={64}
                placeholder="About 2023"
                defaultValue={photo?.digitized}
              />
              <small>
                Use “When” for the original event. The album follows that date.
              </small>
            </label>
          )}
          <ChapterChoice album={album} value={photo?.chapter_id ?? chapter} />
          <label>
            Caption
            <textarea
              name="caption"
              rows={photo ? 6 : 3}
              maxLength={4000}
              defaultValue={photo?.caption}
              placeholder="What was written on the back?"
            />
          </label>
        </>
      )}
      <Alert error={error} />
      {done(photo ? 'Save changes' : 'Add to album', busy)}
    </form>
  )
}

function Tag({
  album,
  show,
  save,
  notify,
  photo,
  tag,
}: Props & { photo: Photo; tag?: Marker }) {
  const [point, setPoint] = useState(tag ? { x: tag.x, y: tag.y } : null)
  const [zoom, setZoom] = useState(
    tag
      ? (tag.zoom ??
          Math.min(9, Math.max(4, (6.85 * photo.width) / photo.height)))
      : 3.5,
  )
  const { run, error, busy, setError } = useTask()
  const name = faceName(album, tag)
  const linked =
    tag &&
    [...album.stories, ...album.questions].some((s) => s.marker_id === tag.id)
  const held = !!album.faceReview && !!(tag?.person_id || linked)
  const [confirm, setConfirm] = useState(false)
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (!point) {
          setError('Tap a face to place a marker.')
          return
        }
        const text = String(
          new FormData(e.currentTarget).get('name') || '',
        ).trim()
        void run(async () => {
          await save({
            type: 'tag',
            photo: photo.id,
            marker: tag?.id ?? null,
            revision: tag?.revision,
            point,
            zoom,
            name: text,
          })
          show(null)
          notify(text ? 'Saved ' + text : 'Saved an unnamed face')
        })
      }}
    >
      <div className="edit-picture">
        <button
          type="button"
          className="positioner"
          aria-label="Choose a face on the photo"
          onKeyDown={(e) => {
            const n = 0.01,
              p = point ?? { x: 0.5, y: 0.5 }
            if (e.key.startsWith('Arrow')) {
              e.preventDefault()
              setPoint({
                x: Math.max(
                  0,
                  Math.min(
                    1,
                    p.x +
                      (e.key === 'ArrowLeft'
                        ? -n
                        : e.key === 'ArrowRight'
                          ? n
                          : 0),
                  ),
                ),
                y: Math.max(
                  0,
                  Math.min(
                    1,
                    p.y +
                      (e.key === 'ArrowUp'
                        ? -n
                        : e.key === 'ArrowDown'
                          ? n
                          : 0),
                  ),
                ),
              })
            }
          }}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            setPoint(
              e.detail
                ? {
                    x: (e.clientX - rect.left) / rect.width,
                    y: (e.clientY - rect.top) / rect.height,
                  }
                : (point ?? { x: 0.5, y: 0.5 }),
            )
            setConfirm(false)
            setError('')
          }}
        >
          <img src={preview(photo)} alt={photo.title} draggable={false} />
          {point && (
            <span
              className="spot"
              style={{ left: point.x * 100 + '%', top: point.y * 100 + '%' }}
            />
          )}
        </button>
      </div>
      <small>Tap the photo or use the arrow keys to move the circle.</small>
      <div className="name-row">
        {point && <Portrait photo={photo} marker={point} scale={zoom} />}
        <label>
          {held ? 'Name' : 'Name (optional)'}
          <input
            name="name"
            readOnly={held}
            list={held ? undefined : 'names'}
            defaultValue={name}
            placeholder="Who is this?"
            autoComplete="off"
            maxLength={100}
          />
        </label>
        <datalist id="names">
          {album.people.map((person) => (
            <option key={person.id} value={person.name} />
          ))}
        </datalist>
      </div>
      {tag && album.faceReview && (
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => show({ type: 'faces', marker: tag.id })}
        >
          <ScanFace /> Review faces
        </button>
      )}
      {point && (
        <label className="portrait-scale">
          Portrait zoom
          <input
            type="range"
            min={1}
            max={14}
            step={0.1}
            value={zoom}
            aria-valuetext={zoom.toFixed(1) + ' times'}
            onChange={(event) => setZoom(event.currentTarget.valueAsNumber)}
          />
        </label>
      )}
      {photo.caption && (
        <details>
          <summary>Read the caption</summary>
          <p className="caption">{photo.caption}</p>
        </details>
      )}
      {linked && (
        <small>
          {album.faceReview
            ? 'A story or question is linked to this face. Its name is locked.'
            : 'Questions and stories will stay with this circle if you change the name.'}
        </small>
      )}
      <Alert error={error} />
      {done('Save person', busy)}
      {tag && (
        <div className="extra-actions">
          {tag.person_id && (
            <a
              className="text-action"
              href={
                album.kind === 'family'
                  ? treeURL(tag.person_id)
                  : '#person/' + tag.person_id
              }
              onClick={() => show(null)}
            >
              {album.kind === 'family' ? 'Family tree' : 'Their memories'}{' '}
              <ArrowUpRight />
            </a>
          )}
          {tag.person_id && (
            <a
              className="text-action"
              href={'#person/' + tag.person_id}
              onClick={() => show(null)}
            >
              See their page <ArrowUpRight />
            </a>
          )}
          <button
            className="text-action"
            type="button"
            onClick={() => show({ type: 'ask', photo, tag })}
          >
            <MessageCircleQuestion />
            Ask about them
          </button>
          {album.kind === 'workplace' ? (
            <DeleteButton
              show={show}
              item="marker"
              id={tag.id}
              label={name || 'Unnamed tag'}
            />
          ) : (
            !linked &&
            !tag.person_id && (
              <button
                className="text-action danger"
                type="button"
                disabled={busy}
                onClick={() => {
                  if (!confirm) {
                    setConfirm(true)
                    return
                  }
                  void run(async () => {
                    await save({
                      type: 'remove',
                      photo: photo.id,
                      marker: tag.id,
                      revision: tag.revision,
                    })
                    show(null)
                    notify('Tag removed')
                  })
                }}
              >
                <Trash2 />
                {confirm ? 'Confirm removal' : 'Remove tag'}
              </button>
            )
          )}
        </div>
      )}
    </form>
  )
}

function Subject({
  album,
  photo,
  id,
  change,
}: Controls & { photo: Photo; id: string; change: (s: string) => void }) {
  const list = markersFor(album, photo)
  const current = list.find((m) => m.id === id)
  if (!list.length) return null
  return (
    <div className="name-row">
      {current && <Portrait photo={photo} marker={current} />}
      <label>
        About
        <select value={id} onChange={(e) => change(e.currentTarget.value)}>
          <option value="">The whole photo</option>
          {list.map((m, i) => (
            <option value={m.id} key={m.id}>
              {faceName(album, m) || 'Person ' + (i + 1) + ' from the left'}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

function Ask({
  panel,
  props,
}: {
  panel: Extract<Panel, { type: 'ask' }>
  props: Props
}) {
  const { show, save, album } = props
  const { photo, tag } = panel
  const [subject, change] = useState(tag?.id || '')
  const { busy, run, error, setError } = useTask()
  const [prompt, setPrompt] = useState('')
  const selected = album.markers.find((m) => m.id === subject)
  const who = faceName(album, selected)
  const sample = subject
    ? who
      ? 'What do you remember most about ' + who + '?'
      : 'Who is this, and how did you know them?'
    : 'What was happening just before this photo was taken?'
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (!prompt.trim()) {
          setError('Write a question for someone who was there.')
          return
        }
        void run(async () => {
          const { id } = await save({
            type: 'ask',
            photo: photo.id,
            marker: subject || null,
            prompt,
          })
          show({
            type: 'link',
            question: {
              id: id!,
              photo_id: photo.id,
              marker_id: subject || null,
              prompt,
              created_at: new Date().toISOString(),
              expires_at: null,
            },
          })
        })
      }}
    >
      <Subject {...props} photo={photo} id={subject} change={change} />
      <label>
        Your question
        <textarea
          rows={3}
          maxLength={500}
          required
          placeholder="What would you like to know?"
          value={prompt}
          onChange={(e) => setPrompt(e.currentTarget.value)}
        />
      </label>
      <button
        type="button"
        className="suggestion"
        onClick={() => setPrompt(sample)}
      >
        <span>Try this question</span>
        {sample}
      </button>
      <small>
        Your question stays private until you create a link and share it
        yourself.
      </small>
      <Alert error={error} />
      {done('Save question', busy)}
    </form>
  )
}

function ShareQuestion({
  question,
  album,
  save,
  show,
  notify,
}: Props & { question: Question }) {
  const [url, setURL] = useState('')
  const local = useLocalLinks()
  const [copied, setCopied] = useState(false)
  const { run, error, busy } = useTask()
  const [openedAt] = useState(() => Date.now())
  const active =
    Boolean(
      question.expires_at && Date.parse(question.expires_at) > openedAt,
    ) || !!url
  const photo = album.photos.find((p) => p.id === question.photo_id)!
  const tag = album.markers.find((m) => m.id === question.marker_id)
  function link(share: boolean) {
    void run(async () => {
      const { token } = await save({
        type: 'link',
        question: question.id,
        share,
      })
      if (token) {
        setURL(location.origin + '/answer#' + token)
        setCopied(false)
      } else {
        show(null)
        notify('The link is off. Your question is saved.')
      }
    })
  }
  return (
    <div className="stack">
      <div className="asked">
        {tag ? (
          <Portrait photo={photo} marker={tag} />
        ) : (
          <img src={preview(photo, true)} alt="" />
        )}
        <p>{question.prompt}</p>
      </div>
      <p>
        Anyone with this link can see this photo, its title, place, date, and
        the selected person’s name. They can send one answer within seven days.
        The rest of your album stays private.
      </p>
      <LocalLinkNote />
      {active && !url && (
        <small>
          The current link expires on {formatDate(question.expires_at!)}. Making
          a new link turns the old one off.
        </small>
      )}
      {url && (
        <>
          <label>
            Private link
            <input
              type="text"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <button
            className="button primary"
            onClick={() =>
              void run(async () => {
                try {
                  await navigator.clipboard.writeText(url)
                  setCopied(true)
                } catch {
                  throw new Error('Select the private link above and copy it.')
                }
              })
            }
          >
            {copied ? (
              <>
                <Check />
                Copied
              </>
            ) : (
              <>
                <Copy />
                {local ? 'Copy test link' : 'Copy link'}
              </>
            )}
          </button>
        </>
      )}
      {!url && (
        <button
          className="button primary"
          disabled={busy}
          onClick={() => link(true)}
        >
          {busy ? <Busy /> : <LinkIcon />}
          {active ? 'Replace link' : 'Create private link'}
        </button>
      )}
      <Alert error={error} />
      <div className="extra-actions">
        <button className="text-action" onClick={() => show(null)}>
          {active ? 'Done' : 'Keep private'}
        </button>
        {active && (
          <button
            className="text-action danger"
            disabled={busy}
            onClick={() => link(false)}
          >
            <Unlink />
            Turn off link
          </button>
        )}
      </div>
    </div>
  )
}

function Tell({
  panel,
  props,
}: {
  panel: Extract<Panel, { type: 'story' }>
  props: Props
}) {
  const { photo, tag, mode, question, editing } = panel
  const { show, save, notify } = props
  const [subject, change] = useState(tag?.id || '')
  return (
    <StoryForm
      mode={mode}
      editing={editing}
      onSave={async (values, file) => {
        await save(
          editing
            ? { type: 'amend', story: editing.id, ...values }
            : {
                type: 'story',
                photo: photo.id,
                marker: subject || null,
                question: question?.id ?? null,
                ...values,
              },
          file,
        )
        show(null)
        notify(editing ? 'Story updated' : 'Story saved with the photo')
      }}
    >
      {props.album.kind === 'workplace' && !editing && (
        <p className="memory-context">
          <strong>{photo.title}</strong>
          <small>Everyone in this album can see your message.</small>
        </p>
      )}
      {question ? (
        <div className="asked">
          {tag ? <Portrait photo={photo} marker={tag} /> : null}
          <p>{question.prompt}</p>
        </div>
      ) : (
        !editing && (
          <Subject {...props} photo={photo} id={subject} change={change} />
        )
      )}
    </StoryForm>
  )
}

function Rename({ save, person, show, notify }: Props & { person: Person }) {
  const { busy, error, run } = useTask()
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const name = String(
          new FormData(e.currentTarget).get('name') || '',
        ).trim()
        void run(async () => {
          await save({ type: 'rename', person: person.id, name })
          show(null)
          notify('Name updated across the album')
        })
      }}
    >
      <label>
        Name
        <input
          required
          name="name"
          maxLength={100}
          defaultValue={person.name}
        />
      </label>
      <small>This changes the name on all of this person’s photos.</small>
      <Alert error={error} />
      {done('Save name', busy)}
    </form>
  )
}
export default function Panels({
  panel,
  signOut,
  ...props
}: Props & { panel: Panel; signOut: () => Promise<void> }) {
  const { show, album } = props
  const close = () => show(null)
  const { run, error, busy } = useTask()
  const [drafts, setDrafts] = useState(0)
  switch (panel.type) {
    case 'download':
      return (
        <Modal close={close} title="Download album">
          <FarewellDownload key={album.id} album={album} />
        </Modal>
      )
    case 'delete':
      return <ConfirmDelete panel={panel} {...props} />
    case 'editQuestion':
      return (
        <Modal close={close} title="Edit question">
          <EditQuestion question={panel.question} {...props} />
        </Modal>
      )
    case 'editStory':
      return (
        <Modal close={close} title="Edit message">
          <StoryForm
            editing={panel.story}
            onSave={async (values) => {
              await props.save({
                type: 'amend',
                story: panel.story.id,
                ...values,
              })
              close()
              props.notify('Message updated')
            }}
          />
        </Modal>
      )
    case 'voice':
      return <RecordPanel {...props} />
    case 'credits':
      return (
        <Modal close={close} title="Speakers and photo">
          <CreditEditor {...props} story={panel.story} />
        </Modal>
      )
    case 'message':
      return (
        <Modal close={close} title="Write a message">
          <StoryForm
            submit="Save message"
            onSave={async (values, file) => {
              await props.save({ type: 'message', ...values }, file)
              close()
              props.notify('Message saved')
            }}
          >
            <p className="memory-context">
              <small>Everyone in this album can see your message.</small>
            </p>
          </StoryForm>
        </Modal>
      )
    case 'person':
      return (
        <Modal close={close} title="Add a person">
          <PersonForm {...props} />
        </Modal>
      )
    case 'chapter':
      return (
        <Modal close={close} title={panel.chapter ? 'Edit role' : 'Add a role'}>
          <ChapterForm chapter={panel.chapter} {...props} />
        </Modal>
      )
    case 'newAlbum':
    case 'describe':
      return (
        <Modal
          close={close}
          title={
            panel.type === 'newAlbum' ? 'Create a private album' : 'Edit album'
          }
        >
          <AlbumForm create={panel.type === 'newAlbum'} {...props} />
        </Modal>
      )
    case 'invite':
      return (
        <Modal close={close} title="Invite one person">
          <MemberForm {...props} />
        </Modal>
      )
    case 'clip':
      return (
        <Modal
          close={close}
          title={panel.clip ? 'Edit clip' : 'Add audio or video'}
        >
          <ClipForm
            {...props}
            clip={panel.clip}
            person={panel.person}
            chapter={panel.chapter}
          />
        </Modal>
      )
    case 'new':
      return (
        <Modal close={close} title="Add a photo">
          <EditPhoto {...props} chapter={panel.chapter} />
        </Modal>
      )
    case 'history':
      return (
        <Modal close={close} title="Photo details">
          <PhotoChanges photo={panel.photo} {...props} />
        </Modal>
      )
    case 'edit':
      return (
        <Modal close={close} title="Edit photo details">
          <EditPhoto {...props} photo={panel.photo} />
        </Modal>
      )
    case 'faces':
      return (
        <Modal close={close} title="Review faces">
          <FaceReview album={album} marker={panel.marker} save={props.save} />
        </Modal>
      )
    case 'tag':
      return (
        <Modal
          close={close}
          title={panel.tag?.person_id ? 'Edit person' : 'Who is this?'}
        >
          <Tag {...props} tag={panel.tag} photo={panel.photo} />
        </Modal>
      )
    case 'rename':
      return (
        <Modal close={close} title="Edit name">
          <Rename {...props} person={panel.person} />
        </Modal>
      )
    case 'ask':
      return (
        <Modal
          close={close}
          title={album.kind === 'family' ? 'Ask a relative' : 'Ask a colleague'}
        >
          <Ask props={props} panel={panel} />
        </Modal>
      )
    case 'link':
      return (
        <Modal close={close} title="Invite an answer">
          <ShareQuestion
            {...props}
            question={
              album.questions.find((q) => q.id === panel.question.id) ??
              panel.question
            }
          />
        </Modal>
      )
    case 'story':
      return (
        <Modal
          close={close}
          title={
            panel.editing
              ? 'Edit story'
              : panel.question
                ? 'Answer this question'
                : 'Tell a story'
          }
        >
          <Tell props={props} panel={panel} />
        </Modal>
      )
    case 'about': {
      const p = panel.photo
      return (
        <Modal close={close} title="Photo details">
          <div className="stack">
            <h3>{p.title}</h3>
            <p>{[p.place, p.taken].filter(Boolean).join(' · ')}</p>
            <p className="quiet">
              {p.format !== 'unknown' && (
                <>
                  {copyNames[p.format]}
                  {p.digitized ? ' · ' + p.digitized : ''}
                  <br />
                </>
              )}
              Added {formatDate(p.created_at)}
            </p>
            {p.chapter_id && (
              <a
                className="text-action"
                href={'#roles/' + p.chapter_id}
                onClick={close}
              >
                {album.chapters.find((c) => c.id === p.chapter_id)?.title}{' '}
                <ArrowUpRight />
              </a>
            )}
            {p.caption && (
              <div>
                <div className="eyebrow">Caption</div>
                <p className="caption">{p.caption}</p>
              </div>
            )}
            {p.source.startsWith('https://') && (
              <a
                className="text-action"
                href={p.source}
                target="_blank"
                rel="noopener noreferrer"
              >
                View original post <ArrowUpRight />
              </a>
            )}
            <button
              className="button primary"
              onClick={() => show({ type: 'edit', photo: p })}
            >
              Edit details
            </button>
            <a
              className="text-action"
              href={scoped('/api/media/original/' + p.id)}
              download
            >
              <Download />
              Download original photo
            </a>
            <a
              className="text-action"
              href={scoped('/api/export/' + p.id)}
              download
            >
              <Download />
              Download photo and stories (.zip)
            </a>
            {album.kind === 'workplace' && (
              <DeleteButton
                show={show}
                item="photo"
                id={p.id}
                label={p.title}
              />
            )}
          </div>
        </Modal>
      )
    }
    case 'full':
      return (
        <Modal close={close} wide title={panel.photo.title}>
          <img
            className="full-photo"
            alt={panel.photo.title}
            src={preview(panel.photo)}
          />
        </Modal>
      )
    case 'settings':
      return (
        <Modal
          close={close}
          title={
            album.access.authority === 'owner' ? 'Album settings' : album.title
          }
        >
          <div className="stack">
            <div className="eyebrow">
              <LockKeyhole /> Private album
            </div>
            <AlbumAccess {...props} />
            <LeavingVisits album={album} onCount={setDrafts} />
            <Alert error={error} />
            <button
              className="button"
              disabled={busy}
              onClick={() => void run(signOut)}
            >
              <LogOut />
              {drafts ? 'Sign out and keep recordings' : 'Sign out'}
            </button>
          </div>
        </Modal>
      )
  }
}
