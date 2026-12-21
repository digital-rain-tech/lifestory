'use client'
import { useState } from 'react'
import { editor } from '@/lib/model'
import {
  ArrowRight,
  FileInput,
  Pencil,
  Play,
  Plus,
  Search,
  UsersRound,
} from 'lucide-react'
import {
  type Entry,
  type Family,
  type Memory,
  firstPerson,
  tourStops,
  treeURL,
} from '@/lib/family'
import { PortraitRing } from './portrait-ring'
import { Modal, Portrait, count, type Save } from './common'
import type { Controls } from './forms'
import { TreeEditor, type EditMode } from './tree-editor'
import { Face, Reader, type TourProps } from './tree-reader'

type Props = Controls &
  TourProps & {
    index: Family
    id?: string
    save: Save
    notify: (s: string) => void
  }
type DirectoryMode = 'everyone' | 'relatives'
function Directory({
  index,
  focus,
  mode,
  close,
}: {
  index: Family
  focus: Entry
  mode: DirectoryMode
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const relatives = new Map(focus.relatives.map((r) => [r.person.id, r.role]))
  const source =
    mode === 'everyone'
      ? [...index.values()]
      : focus.relatives.map((r) => index.get(r.person.id)!)
  const people = source.filter((e) =>
    e.person.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <Modal
      close={close}
      title={
        mode === 'everyone'
          ? 'Find someone'
          : focus.person.name + '’s relatives'
      }
    >
      <label className="search">
        <Search />
        <input
          type="search"
          autoComplete="off"
          value={query}
          aria-label="Find a person"
          placeholder="Search by name"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="tree-directory">
        {people.map((e) => (
          <a key={e.person.id} href={treeURL(e.person.id)} onClick={close}>
            <Face entry={e} />
            <span>
              {e.person.name}
              <small>
                {e === focus
                  ? 'In the center'
                  : (relatives.get(e.person.id) ??
                    count(e.memories.length, 'memory', 'memories'))}
              </small>
            </span>
            <ArrowRight />
          </a>
        ))}
        {!people.length && <p className="quiet">No matching names.</p>}
      </div>
    </Modal>
  )
}

function StartTree({
  album,
  show,
  change,
}: Controls & { change: (mode: EditMode) => void }) {
  const photo = album.photos.find((p) =>
    album.markers.some((m) => m.photo_id === p.id),
  )
  const tags = photo ? album.markers.filter((m) => m.photo_id === photo.id) : []
  return (
    <div className="tree-start">
      <UsersRound />
      <h2>Who would you like to start with?</h2>
      {photo && (
        <>
          <p>
            Choose a face from <em>{photo.title}</em> to give them a name.
          </p>
          <div className="start-faces">
            {tags.map((tag, i) => (
              <button
                key={tag.id}
                aria-label={'Name person ' + (i + 1)}
                onClick={() => show({ type: 'tag', photo, tag })}
              >
                <Portrait photo={photo} marker={tag} />
              </button>
            ))}
          </div>
        </>
      )}
      <div className="tree-tools">
        <button className="button primary" onClick={() => change('person')}>
          <Plus />
          Add a person
        </button>
        {album.photos.length ? (
          <a className="button" href="#photos">
            Choose a photo
          </a>
        ) : (
          <button className="button" onClick={() => show({ type: 'new' })}>
            Add a photo
          </button>
        )}
      </div>
      <button className="text-action" onClick={() => change('import')}>
        <FileInput />
        Review a draft
      </button>
    </div>
  )
}

export default function FamilyTree({
  index,
  id,
  tour,
  setTour,
  ...props
}: Props) {
  const manage = editor(props.album.access.authority)
  const entry = (id ? index.get(id) : undefined) ?? firstPerson(index)
  const [mode, change] = useState<EditMode>()
  const [chosen, pick] = useState<{ subject: string; key: string }>()
  const current =
    entry?.memories.find(
      (m) => chosen?.subject === entry.person.id && m.key === chosen.key,
    ) ?? entry?.memories[0]
  const select = (m: Memory) => {
    if (entry) pick({ subject: entry.person.id, key: m.key })
  }
  const [directory, find] = useState<DirectoryMode>()
  const canTour =
    entry && !tour && [...index.values()].some((e) => e.memories.length)
  function start() {
    if (!entry) return
    const stops = tourStops(index, entry.person.id)
    if (!stops.length) return
    setTour({ stops, at: 0, playing: true })
    location.hash = 'tour'
  }
  return (
    <main className="wrap family">
      <header className="family-title">
        <h1>Family tree</h1>
        {entry && (
          <div className="tree-tools">
            <button className="text-action" onClick={() => find('everyone')}>
              <Search />
              Find someone
            </button>
            {manage && (
              <button className="text-action" onClick={() => change('manage')}>
                <Pencil />
                Edit tree
              </button>
            )}
            {canTour && (
              <button className="button primary" onClick={start}>
                <Play />
                Take a tour
              </button>
            )}
          </div>
        )}
      </header>
      {entry ? (
        <div className="tree-spread">
          <PortraitRing
            portrait={(id) =>
              id === entry.person.id && current && 'photo' in current ? (
                <Portrait photo={current.photo} marker={current.tag} small />
              ) : (
                <Face entry={index.get(id)!} />
              )
            }
            href={(id, own) => (own && manage ? '#person/' + id : treeURL(id))}
            centerTitle={
              manage ? undefined : 'View ' + entry.person.name + '’s memories'
            }
            onChoose={
              manage
                ? undefined
                : (next, own) => {
                    if (own)
                      document
                        .querySelector<HTMLElement>('.tree-reader')
                        ?.focus()
                    else window.location.hash = treeURL(next)
                  }
            }
            entry={entry}
            index={index}
            showList={() => find('relatives')}
            edit={manage ? () => change('connect') : undefined}
          />
          <Reader
            key={entry.person.id}
            album={props.album}
            manage={manage}
            active={current?.key}
            entry={entry}
            index={index}
            play={setTour}
            select={select}
          />
        </div>
      ) : manage ? (
        <StartTree {...props} change={change} />
      ) : (
        <p>No one has been added to this family tree yet.</p>
      )}
      {directory && entry && (
        <Directory
          mode={directory}
          index={index}
          focus={entry}
          close={() => find(undefined)}
        />
      )}
      {manage && mode && (
        <TreeEditor
          {...props}
          key={mode}
          close={() => change(undefined)}
          mode={mode}
          change={change}
          entry={entry}
        />
      )}
    </main>
  )
}
