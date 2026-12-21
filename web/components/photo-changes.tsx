'use client'
import { useEffect, useState } from 'react'
import { History, Pencil } from 'lucide-react'
import type { Photo } from '@/lib/model'
import {
  comparisonName,
  inQuestion,
  type Correction,
  type Revision,
} from '@/lib/shared-facts'
import type { Controls, Props } from './forms'
import { Alert, Busy, failure, request, scoped } from './common'
import { FactHistory } from './fact-history'

export function FactActions({
  album,
  photo,
  show,
  edit = false,
}: Controls & { photo: Photo; edit?: boolean }) {
  const open = inQuestion(photo)
  const changes = Object.keys(photo.heads ?? {}).length > 0
  const canEdit = edit && album.access.authority !== 'viewer'
  if (!changes && !canEdit) return null
  return (
    <div className="facts-entry">
      {canEdit && (
        <button
          type="button"
          className="text-action"
          onClick={() => show({ type: 'edit', photo })}
        >
          <Pencil aria-hidden />
          Edit details
        </button>
      )}
      {changes && (
        <button
          type="button"
          className="text-action"
          data-compare={open.length || undefined}
          onClick={() => show({ type: 'history', photo })}
        >
          <History aria-hidden />
          {open.length ? comparisonName(open) : 'Changes'}
        </button>
      )}
    </div>
  )
}

export function PhotoChanges({
  album,
  photo,
  show,
  save,
  notify,
}: Props & { photo: Photo }) {
  const [history, setHistory] = useState<Revision[]>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const [unsaved, keep] = useState<{ message: string; value?: string }>()
  const actor = album.id + '/' + (album.access.member ?? 'owner')
  const close = () => show(null)
  const id = photo.id
  useEffect(() => {
    const abort = new AbortController()
    request<{ revisions: Revision[] }>(
      scoped('/api/album/history?photo=' + id),
      {
        headers: { 'x-album-actor': actor },
        signal: abort.signal,
      },
    )
      .then(({ revisions }) => {
        if (abort.signal.aborted) return
        setHistory(revisions)
        setError('')
      })
      .catch((e) => {
        if (!abort.signal.aborted) setError(failure(e))
      })
    return () => abort.abort()
  }, [id, actor, attempt])
  async function apply(edit: Correction) {
    try {
      const { conflict } = await save({
        type: 'facts',
        photo: id,
        edits: [edit],
      })
      keep(undefined)
      const others = history?.some(
        (r, i, list) =>
          r.field !== edit.field &&
          r.kind === 'alternative' &&
          list.findIndex((x) => x.field === r.field) === i,
      )
      if (conflict || others) {
        retry((n) => n + 1)
      } else {
        close()
        notify(
          edit.kind === 'undo'
            ? 'Previous detail restored'
            : 'Photo details saved',
        )
      }
    } catch (e) {
      // A stale decision may have just been settled by another member.
      // Keep their latest version and the local wording for comparison.
      keep({
        message: failure(e),
        value: edit.kind === 'undo' ? undefined : edit.value,
      })
      retry((n) => n + 1)
    }
  }
  const current = album.photos.find((p) => p.id === id) ?? photo
  return (
    <>
      <p className="facts-title">{current.title}</p>
      <Alert error={error} />
      {error && (
        <button
          type="button"
          className="text-action"
          onClick={() => retry((n) => n + 1)}
        >
          Reload changes
        </button>
      )}
      {unsaved && (
        <p className="facts-draft" role="alert">
          {unsaved.message}
          {unsaved.value !== undefined && (
            <>
              {' '}
              Your entry was <strong>{unsaved.value || 'Unknown'}</strong>.
            </>
          )}
        </p>
      )}
      {history ? (
        <FactHistory
          history={history}
          save={album.access.authority === 'viewer' ? undefined : apply}
          close={close}
        />
      ) : (
        !error && <Busy />
      )}
    </>
  )
}
