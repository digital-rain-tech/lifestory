import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { action } from '../lib/actions'
import {
  choices,
  corrections,
  earlierValues,
  shownDetail,
  yearOptions,
  type Revision,
} from '../lib/shared-facts'

const print = {
  id: randomUUID(),
  title: 'In the kitchen',
  taken: '1984',
  place: '',
  heads: { taken: { version: 4, open: true } },
}
test('editing one field sends only what changed at the version the person saw', () => {
  assert.deepEqual(corrections(print, { ...print, place: ' Toronto ' }), [
    { field: 'place', kind: 'change', value: 'Toronto', base: 0 },
  ])
  assert.deepEqual(corrections(print, { ...print, taken: ' 1984 ' }), [])
  assert.deepEqual(corrections(print, { ...print, taken: '1985' }), [
    { field: 'taken', kind: 'change', value: '1985', base: 4 },
  ])
  assert.equal(shownDetail(print, 'taken'), '1984?')
  assert.equal(shownDetail(print, 'title'), print.title)
  assert.equal(shownDetail({ ...print, taken: '' }, 'taken'), 'Date uncertain')
})
test('comparison includes the original, and older discussions stay closed until someone reopens one', () => {
  const row = (
    version: number,
    kind: Revision['kind'],
    before: string,
    value: string,
    author: string,
  ): Revision => ({
    field: 'taken',
    version,
    based_on: version - 1,
    kind,
    before,
    value,
    author,
    created_at: '2026-01-01T00:00:00Z',
  })
  const history = [row(1, 'alternative', '1984', '1985', 'Yan')]
  assert.deepEqual(choices(history, 'taken'), [
    { value: '1984', author: 'Original entry' },
    { value: '1985', author: 'Yan' },
  ])
  history.unshift(row(2, 'merge', '1984', '1984', 'Mei'))
  assert.deepEqual(choices(history, 'taken'), [])
  history.unshift(row(3, 'alternative', '1984', '1986', 'Wai'))
  assert.equal(yearOptions(choices(history, 'taken')), '1984 or 1986')
  history.unshift(row(4, 'alternative', '1984', 'Around 1985', 'Ah Ling'))
  assert.equal(yearOptions(choices(history, 'taken')), null)
  assert.deepEqual(earlierValues(history, history[0]), [])
  history.unshift(row(5, 'merge', '1984', 'Mid 1980s', 'Yan'))
  assert.deepEqual(earlierValues(history, history[0]), [
    'Around 1985',
    '1986',
    '1985',
  ])
})
test('the request only accepts bounded sets of uniquely named photo details', () => {
  const one = { field: 'taken', base: 0, kind: 'change', value: '1985' }
  const accepts = (...edits: object[]) =>
    action.safeParse({ type: 'facts', photo: print.id, edits }).success
  assert.ok(accepts(one))
  assert.equal(accepts(), false)
  assert.equal(accepts(one, one), false)
  for (const patch of [
    { value: 'x'.repeat(65) },
    { field: 'title', value: ' ' },
    { field: 'caption' },
    { field: 'digitized' },
    { base: -1 },
    { base: 0.1 },
    { base: 2 ** 31 },
    { author: 'Yan' },
    { before: 'anything' },
    { kind: 'delete' },
  ]) {
    assert.equal(accepts({ ...one, ...patch }), false)
  }
})
