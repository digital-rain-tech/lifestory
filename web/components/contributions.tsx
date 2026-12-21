'use client'
import { Check, PenLine, Trash2 } from 'lucide-react'
import type { ItemKind, Question, Story } from '@/lib/model'
import { Alert, Busy, Modal, useTask } from './common'
import type { Panel, Props, Show } from './forms'

const kinds = {
  photo: 'photo',
  clip: 'clip',
  story: 'message',
  person: 'person',
  chapter: 'role',
  marker: 'tag',
  question: 'question',
}
const consequences = {
  photo:
    'The photo, tags and question links will be removed. All replies and voice notes will stay under Messages in All years.',
  clip: 'The recording or video and its tags will be removed from the album.',
  story:
    'This message and any recording attached to it will be removed. Other messages will stay.',
  chapter:
    'The photos, recordings and messages will stay in All years. Only this role and its description will be removed.',
  person:
    'Their name will be removed from photos and clips. Memories and album access will stay the same.',
  marker:
    'This tag will be removed from the photo. Questions and replies will stay with the photo.',
  question:
    'The question and its invitation link will be removed. Answers will stay with the photo.',
}

export type Removal = {
  type: 'delete'
  item: ItemKind
  id: string
  label: string
}

export function DeleteButton({
  show,
  item,
  id,
  label,
}: Omit<Removal, 'type'> & { show: Show }) {
  return (
    <button
      type="button"
      className="text-action danger remove-item"
      onClick={() => show({ type: 'delete', item, id, label })}
    >
      <Trash2 />
      Delete {kinds[item]}
    </button>
  )
}

export function ItemActions({
  show,
  item,
  id,
  label,
  edit,
}: Omit<Removal, 'type'> & { show: Show; edit: Panel }) {
  return (
    <div className="item-actions">
      <button type="button" className="text-action" onClick={() => show(edit)}>
        <PenLine /> Edit {kinds[item]}
      </button>
      <DeleteButton {...{ show, item, id, label }} />
    </div>
  )
}

export const messageLabel = (s: Story) =>
  s.narrator +
  ' · ' +
  (s.body
    ? s.body.slice(0, 120) + (s.body.length > 120 ? '…' : '')
    : 'Voice note')

export function ConfirmDelete({
  panel,
  save,
  show,
  notify,
}: Props & { panel: Removal }) {
  const { item, id, label } = panel
  const { busy, error, run } = useTask()
  const close = () => {
    if (!busy) show(null)
  }
  const remove = () =>
    void run(async () => {
      const { cleanupPending } = await save({ type: 'delete', item, id })
      show(null)
      if (item === 'person' && location.hash === '#person/' + id)
        location.hash = 'people'
      if (
        (item === 'photo' && location.hash === '#photo/' + id) ||
        (item === 'chapter' && location.hash === '#roles/' + id)
      )
        location.hash = 'roles'
      notify(
        cleanupPending
          ? 'Removed from the album. File cleanup will retry.'
          : item === 'chapter'
            ? 'Role deleted. Memories kept in All years.'
            : item === 'photo'
              ? 'Photo deleted. All replies kept.'
              : kinds[item][0].toUpperCase() +
                kinds[item].slice(1) +
                ' deleted',
      )
    })
  return (
    <Modal close={close} title={'Delete this ' + kinds[item] + '?'}>
      <div className="stack delete-confirm">
        <strong>{label}</strong>
        <p>{consequences[item]}</p>
        <small>
          Everyone in this album will see the change. You can’t undo it.
        </small>
        <Alert error={error} />
        <div className="delete-options">
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
          <button
            type="button"
            className="button red"
            disabled={busy}
            onClick={remove}
          >
            {busy ? <Busy /> : <Trash2 />}
            {busy ? 'Deleting…' : 'Delete ' + kinds[item]}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function EditQuestion({
  question,
  save,
  show,
  notify,
}: Props & { question: Question }) {
  const { busy, error, run } = useTask()
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const prompt = String(
          new FormData(e.currentTarget).get('prompt') || '',
        ).trim()
        void run(async () => {
          if (!prompt) throw Error('Enter a question.')
          await save({ type: 'editQuestion', question: question.id, prompt })
          show(null)
          notify('Question updated')
        })
      }}
    >
      <label>
        Question
        <textarea
          name="prompt"
          defaultValue={question.prompt}
          maxLength={500}
          required
          rows={3}
        />
      </label>
      <small>
        Saving keeps all answers and turns off any previous invitation link.
      </small>
      <Alert error={error} />
      <button className="button primary" disabled={busy}>
        {busy ? <Busy /> : <Check />}Save question
      </button>
    </form>
  )
}
