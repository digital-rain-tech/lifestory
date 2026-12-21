import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewSuggestions } from '../studio/metadata.js'
import { makeReview } from '../studio/face-review.js'
import { album, family } from '../public/preview/memories.js'

const { fresh, indexFaces, correct, choosePortrait, cover, placeFace } =
  makeReview(album, family)
const assignments = (state = fresh(), predictions?: Map<string, string>) => {
  const faces = indexFaces(state, predictions)
  return Object.fromEntries(
    faces.map((f: { id: string; person: string | null }) => [f.id, f.person]),
  )
}
test('two wrong faces can leave Mum without affecting the other people in the prints', () => {
  const before = fresh()
  assert.equal(cover(before, 'mum')?.id, 'shop-0')
  const after = correct(before, [
    { id: 'shop-0', from: 'mum', to: 'ling' },
    { id: 'tape-0', from: 'mum', to: null },
  ])
  assert.deepEqual(assignments(after), {
    ...assignments(before),
    'shop-0': 'ling',
    'tape-0': null,
  })
  assert.equal(assignments(after)['shop-1'], 'dad')
  assert.ok(cover(after, 'mum')?.confirmed)
  assert.equal(cover(after, 'mum')?.id, 'tea-2')
  assert.equal(cover(before, 'mum')?.id, 'shop-0')
  const again = assignments(
    after,
    new Map([
      ['shop-0', 'mum'],
      ['tape-0', 'mum'],
    ]),
  )
  assert.equal(again['shop-0'], 'ling')
  assert.equal(again['tape-0'], null)
  assert.throws(() =>
    correct(after, [{ id: 'shop-0', from: 'mum', to: 'dad' }]),
  )
})

test('a portrait is independent of grouping and a bad portrait need never return', () => {
  const state = fresh()
  const pinned = choosePortrait(state, 'mum', 'parents-2')
  assert.deepEqual(assignments(pinned), assignments(state))
  assert.equal(cover(pinned, 'mum')?.id, 'parents-2')
  assert.throws(() => choosePortrait(pinned, 'mum', 'parents-0'))
  const removed = correct(pinned, [{ id: 'parents-2', from: 'mum', to: null }])
  assert.equal(cover(removed, 'mum')?.id, 'tea-2')
  assert.equal(assignments(removed)['parents-1'], 'ling')
  assert.equal(assignments(removed)['parents-0'], 'dad')
})
test('uncertain, neither and assigned are separate choices, including two faces in the same photo', () => {
  const state = fresh()
  const hold = correct(
    state,
    [{ id: 'reunion-1', from: 'ling', to: null }],
    ['ling', 'yan'],
  )
  assert.deepEqual(hold.unsure['reunion-1'], ['ling', 'yan'])
  assert.equal(assignments(hold)['reunion-0'], 'ling')
  const named = correct(hold, [{ id: 'reunion-1', from: null, to: 'yan' }])
  assert.equal(assignments(named)['reunion-1'], 'yan')
  assert.ok(!Object.hasOwn(named.unsure, 'reunion-1'))
  const neither = correct(state, [{ id: 'travel-0', from: null, to: null }])
  assert.equal(assignments(neither)['travel-0'], null)
  assert.ok(!Object.hasOwn(neither.unsure, 'travel-0'))
  const invalid = { id: 'shop-0', from: 'mum', to: 'dad' }
  assert.throws(() => correct(state, [invalid, invalid]))
  assert.throws(() => correct(state, [{ ...invalid, to: 'x' }]))
  assert.throws(() =>
    correct(state, [{ ...invalid, to: null }], ['mum', 'mum']),
  )
})
test('a missed face can be added by hand without changing a different spot or the source album', () => {
  const photo = album[0]
  const original = structuredClone(photo)
  const state = fresh()
  const added = placeFace(state, photo, 'mum', [0.2, 0.2, 4])
  assert.deepEqual(assignments(added), {
    ...assignments(state),
    'added-0': 'mum',
  })
  assert.deepEqual(photo, original)
  assert.throws(() => placeFace(state, photo, 'mum', [-1, 1, 4]))
  assert.throws(() => placeFace(state, photo, 'unknown', [0.2, 0.2, 4]))
})

test('the review keeps conflicting dates and warns about copy dates and missing evidence', () => {
  const rows = reviewSuggestions([
    {
      field: 'taken',
      value: '1984',
      source: 'inscription',
      quote: 'Dad, 1984',
    },
    {
      field: 'taken',
      value: '1983',
      source: 'relative',
      quote: 'I remember 1983',
    },
    { field: 'taken', value: '2025', source: 'copy', quote: 'Scanned in 2025' },
    {
      field: 'taken',
      value: '1997',
      source: 'relative',
      quote: 'Sometime in the nineties',
    },
    {
      field: 'place',
      value: 'Singapore',
      source: 'inscription',
      quote: 'Kowloon',
    },
  ])
  assert.equal(rows.length, 5)
  assert.match(rows[0].caution, /disagree/)
  assert.match(rows[1].caution, /disagree/)
  assert.match(rows[2].caution, /copy/)
  assert.match(rows[3].caution, /date/)
  assert.match(rows[4].caution, /original words/)
})
