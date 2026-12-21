'use client'
import { useState } from 'react'
import {
  Check,
  Film,
  Link2Off,
  Pencil,
  Plus,
  ScanFace,
  FileInput,
  UserRoundPlus,
} from 'lucide-react'
import { treeURL, type Entry, type Role } from '@/lib/family'
import { planDraft, draftSchema, displayKind } from '@/lib/tree-draft'
import { InputError } from '@/lib/model'
import type { Controls } from './forms'
import { Modal, Alert, Busy, useTask, count, type Save } from './common'

export type EditMode = 'manage' | 'connect' | 'person' | 'import'
type Props = Controls & {
  entry?: Entry
  save: Save
  notify: (s: string) => void
  mode: EditMode
  close: () => void
  change: (mode: EditMode) => void
}

function ImportDraft({ album, save, close, notify }: Props) {
  const { run, error, setError, busy } = useTask()
  const [text, write] = useState('')
  const [preview, setPreview] = useState<ReturnType<typeof planDraft>>()
  function review() {
    try {
      const parsed = draftSchema.parse(JSON.parse(text))
      const all = planDraft(parsed, album.people, album.relationships)
      if (!all.additions.length)
        throw new InputError(
          'All of these connections are already in the tree.',
        )
      const result = planDraft(
        { links: all.additions },
        album.people,
        album.relationships,
      )
      setPreview(result)
      setError('')
    } catch (e) {
      setError(
        e instanceof InputError
          ? e.message
          : 'Paste a draft with 1–40 links in the format shown below.',
      )
    }
  }
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (!preview) return review()
        void run(async () => {
          const { id } = await save({
            type: 'importTree',
            matches: preview.matches,
            draft: { links: preview.additions },
          })
          close()
          location.hash = treeURL(id)
          notify(count(preview.additions.length, 'connection') + ' added')
        })
      }}
    >
      {!preview ? (
        <>
          <p>
            Paste a family tree draft from your assistant. You’ll see the names
            and connections before you save.
          </p>
          <label>
            Draft JSON
            <textarea
              value={text}
              onChange={(e) => write(e.target.value)}
              rows={6}
              autoComplete="off"
              spellCheck={false}
              required
              maxLength={64000}
            />
          </label>
          <details>
            <summary>Show an example</summary>
            <pre className="draft-example">
              {JSON.stringify(
                { links: [{ from: 'Lin', kind: 'parent', to: 'Sam' }] },
                null,
                2,
              )}
            </pre>
            <p>
              Use parent, sibling or partner. Lin is Sam’s parent in this
              example.
            </p>
          </details>
        </>
      ) : (
        <>
          <p>
            Check that each name refers to the right person. Use distinct names
            for two people who share a name.
          </p>
          <ul className="draft-list">
            {preview.matches.map((match) => (
              <li key={match.name}>
                <strong>{match.name}</strong>{' '}
                <span>{match.id ? 'Already in album' : 'New person'}</span>
              </li>
            ))}
          </ul>
          <h3>New connections</h3>
          <ol className="draft-list">
            {preview.additions.map(({ from, kind, to }, i) => (
              <li key={i}>
                <strong>{from}</strong> {displayKind[kind]}{' '}
                <strong>{to}</strong>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="text-action"
            onClick={() => {
              setPreview(undefined)
              setError('')
            }}
            disabled={busy}
          >
            <Pencil />
            Edit draft
          </button>
        </>
      )}
      <Alert error={error} />
      <button className="button primary" disabled={busy}>
        {busy ? <Busy /> : <Check />}
        {preview
          ? 'Save ' + count(preview.additions.length, 'connection')
          : 'Review names & connections'}
      </button>
    </form>
  )
}

function AddRelative({ album, entry, save, mode, notify, close }: Props) {
  const { run, error, busy, setError } = useTask()
  const focus = mode === 'connect' ? entry : undefined
  const [role, setRole] = useState<Role>('parent')
  const [name, setName] = useState('')
  const candidates = album.people.filter(
    (p) =>
      p.id !== focus?.person.id &&
      !focus?.relatives.some((r) => r.person.id === p.id),
  )
  const [source, select] = useState(focus && candidates.length ? '' : 'new')
  const person = candidates.find((p) => p.id === source)
  const raw = source === 'new' ? name.trim() : person?.name
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (!raw || (!person && source !== 'new'))
          return setError('Choose a person or enter a name.')
        void run(async () => {
          if (focus) {
            await save({
              type: 'connect',
              person: focus.person.id,
              relative: person ? { id: person.id } : { name: raw },
              role,
            })
            location.hash = treeURL(focus.person.id)
            notify('Connection saved')
          } else {
            const { id } = await save({ type: 'person', name: raw })
            location.hash = treeURL(id)
            notify('Person added')
          }
          close()
        })
      }}
    >
      {focus && (
        <p>
          Connect someone to <strong>{focus.person.name}</strong>.
        </p>
      )}
      {focus && candidates.length > 0 && (
        <label>
          Relative
          <select
            value={source}
            onChange={(e) => {
              select(e.target.value)
              setError('')
            }}
            required
          >
            <option value="" disabled>
              Choose a person
            </option>
            <option value="new">＋ Add a new person</option>
            {candidates.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {source === 'new' && (
        <label>
          New person’s name
          <input
            autoComplete="off"
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="Name or nickname"
          />
          <small>You can tag a photo later.</small>
        </label>
      )}
      {focus && (
        <>
          <fieldset className="role-picker">
            <legend>How are they related to {focus.person.name}?</legend>
            {(['parent', 'child', 'partner', 'sibling'] as const).map(
              (value) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="role"
                    value={value}
                    checked={role === value}
                    onChange={() => setRole(value)}
                  />
                  {value.charAt(0).toUpperCase() + value.slice(1)}
                </label>
              ),
            )}
          </fieldset>
          {raw && (
            <p className="connection-note" aria-live="polite">
              <strong>{raw}</strong> {displayKind[role]}{' '}
              <strong>{focus.person.name}</strong>.
            </p>
          )}
        </>
      )}
      <Alert error={error} />
      <button className="button primary" disabled={busy}>
        {busy ? <Busy /> : <Check />}
        {focus ? 'Save connection' : 'Add person'}
      </button>
    </form>
  )
}

function Manage({ entry, show, save, change, notify, close }: Props) {
  const [remove, choose] = useState('')
  const { run, error, busy } = useTask()
  if (!entry) return null
  const { person, relatives } = entry
  const selecting = relatives.find((r) => r.link.id === remove)
  if (selecting)
    return (
      <div className="stack">
        <p>
          Remove the connection between <strong>{person.name}</strong> and{' '}
          <strong>{selecting.person.name}</strong>? Both people, their tags and
          all their memories will stay in the album.
        </p>
        <Alert error={error} />
        <button
          className="button red"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await save({ type: 'disconnect', relationship: remove })
              close()
              notify('Connection removed')
            })
          }
        >
          {busy ? <Busy /> : <Link2Off />}Remove connection
        </button>
        <button className="button" disabled={busy} onClick={() => choose('')}>
          Cancel
        </button>
      </div>
    )
  return (
    <div className="stack">
      <h3>{person.name}</h3>
      <div className="tree-tools">
        <button className="button primary" onClick={() => change('connect')}>
          <UserRoundPlus />
          Add a relative
        </button>
        <button
          className="button"
          onClick={() => {
            close()
            show({ type: 'rename', person })
          }}
        >
          <Pencil />
          Edit name
        </button>
      </div>
      {relatives.length > 0 && (
        <ul className="edit-links">
          {relatives.map(({ person: p, role, link }) => (
            <li key={link.id}>
              <div>
                <strong>{p.name}</strong>
                <small>{role}</small>
              </div>
              <button
                className="icon"
                title="Remove connection"
                aria-label={'Disconnect ' + p.name}
                onClick={() => choose(link.id)}
              >
                <Link2Off />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="more-tools">
        <button
          className="text-action"
          onClick={() => {
            close()
            show({ type: 'clip', person })
          }}
        >
          <Film />
          Add audio or video
        </button>
        <a className="text-action" href="#photos" onClick={close}>
          <ScanFace />
          Find a photo to tag
        </a>
        <button className="text-action" onClick={() => change('person')}>
          <Plus />
          Add a person without a connection
        </button>
        <button className="text-action" onClick={() => change('import')}>
          <FileInput />
          Review a draft
        </button>
      </div>
    </div>
  )
}

export function TreeEditor(props: Props) {
  const { mode, close } = props
  return (
    <Modal
      title={
        {
          manage: 'Edit tree',
          person: 'Add a person',
          connect: 'Add a relative',
          import: 'Review a draft',
        }[mode]
      }
      close={close}
    >
      {mode === 'manage' ? (
        <Manage {...props} />
      ) : mode === 'import' ? (
        <ImportDraft {...props} />
      ) : (
        <AddRelative {...props} />
      )}
    </Modal>
  )
}
