import type { Context } from './access'
import type { Action, Result } from './actions'
import { InputError } from './model'
import { denied } from './access'

// The scoped request is a single transaction. Each field has a separate base
// revision. An alternative is a successful save, not an error or a lost edit.
export async function changeFacts(
  { sql, actor }: Context,
  { photo, edits, copy }: Extract<Action, { type: 'facts' }>,
): Promise<Result> {
  if (copy) {
    const { before, after } = copy
    if (after.digitized && !['scan', 'rephoto'].includes(after.format))
      throw new InputError(
        'Choose a scan or photo of a print for the copy date.',
      )
    const [row] =
      await sql`update lifestory.photos set format=${after.format}, digitized=${after.digitized}, caption=${after.caption}
      where album_id=${actor.space} and id=${photo} and format=${before.format}
        and digitized=${before.digitized} and caption=${before.caption} returning id`
    if (!row)
      throw new InputError(
        'The caption or copy details changed. Reopen this photo before saving.',
        409,
      )
  }
  let conflict = false
  for (const edit of edits) {
    const [row] =
      await sql`select lifestory.change_photo_fact(${photo},${edit.field},${edit.base},${edit.kind},${edit.value}) as result`
    switch (row.result) {
      case 'alternative':
        conflict = true
        break
      case 'same':
      case 'changed':
        break
      case 'denied':
        throw denied()
      case 'missing':
        throw new InputError('This photo is no longer here.', 404)
      case 'stale':
        throw new InputError(
          'There’s a newer change. Check the latest details before choosing.',
          409,
        )
      default:
        throw new InputError('Check the details and try again.')
    }
  }
  return { id: photo, conflict }
}
