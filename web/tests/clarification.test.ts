import assert from 'node:assert/strict'
import test from 'node:test'
import {
  clarify,
  questionFor,
  questionKey,
  evidenceFor,
  type Correspondent,
  type Reading,
  type Gap,
  type SourceNote,
} from '../lib/clarification'
import { example } from '../scripts/phone-story/example'
import { choices } from '../scripts/phone-story/result.json'

test('the same call leads to different people, a known answer, or no question', () => {
  const home = example('home', choices)
  assert.equal(home.person?.name, 'Ah Ling')
  assert.equal(home.suggested?.via, 'album')
  assert.equal(
    home.forMember('demo-C')?.prompt,
    'What did your mum do after Wai hung up?',
  )
  assert.equal(home.forMember('demo-A'), null)
  assert.equal(home.forMember('demo-B'), null)
  assert.equal(example('shift', choices).person?.name, 'Wai')
  assert.equal(example('saved', choices).answer, 'Yan recorded the visit.')
  assert.equal(example('saved', choices).suggested, null)
  assert.equal(example('unknown', choices).suggested, null)
  assert.equal(example('home', choices, 'dismissed').suggested, null)
  assert.equal(example('home', choices, 'answered').suggested, null)
  const offline = example('home', choices, 'open', true)
  assert.equal(offline.suggested?.via, 'in-person')
  assert.equal(offline.forMember('demo-C'), null)
})
const gap: Gap = {
  album: 'ours',
  kind: 'family',
  story: 'photo',
  topic: 'date',
  setting: 'reunion',
  version: 'p4',
  status: 'open',
  visibility: 'shared',
  useful: true,
}
const first: SourceNote = {
  ref: 'one',
  person: 'p1',
  album: 'ours',
  quote: 'I took that picture.',
  setting: 'reunion',
  basis: 'source',
  shared: true,
  allowed: true,
}
const second: SourceNote = {
  ...first,
  ref: 'two',
  person: 'p2',
  basis: 'witness',
  quote: 'I was there.',
}
const credit: Correspondent = {
  album: 'ours',
  person: 'p1',
  reachable: 'member',
  optedInMember: 'one',
}
const reading: Reading = {
  version: 'p4',
  pairs: { one: { link: 'firsthand', evidence: first.quote } },
}
const session = { album: 'ours', member: 'one', accepting: true }
const request = { gap, reading, notes: [first], prompt: 'What year was this?' }

test('a passing mention, kinship, copied name or unshared note never qualifies', () => {
  for (const change of [
    { basis: 'mention' },
    { basis: 'quote' },
    { setting: 'another event' },
    { basis: 'relationship' },
    { basis: 'unknown' },
    { allowed: false },
    { shared: false },
    { album: 'elsewhere' },
    { person: '' },
  ] as Partial<SourceNote>[]) {
    const notes = [{ ...first, ...change }]
    assert.deepEqual(evidenceFor(gap, notes), [])
    assert.equal(clarify(gap, reading, notes, [credit]), null)
  }
  for (const update of [
    { kind: 'workplace' },
    { visibility: 'private' },
    { useful: false },
    { status: 'answered' },
    { status: 'dismissed' },
    { status: 'removed' },
  ] as Partial<Gap>[]) {
    assert.deepEqual(evidenceFor({ ...gap, ...update }, [first]), [])
    assert.equal(
      clarify({ ...gap, ...update }, reading, [first], [credit]),
      null,
    )
  }
})
test('a tie, a missing result, or an existing answer means no automatic request', () => {
  const compare = (notes: SourceNote[], link: string) =>
    clarify(
      gap,
      {
        ...reading,
        pairs: { ...reading.pairs, two: { link, evidence: second.quote } },
      },
      notes,
      [credit],
    )
  assert.equal(clarify(gap, reading, [first, second], [credit]), null)
  assert.equal(clarify(gap, reading, [first, first], [credit]), null)
  for (const notes of [
    [first, second],
    [second, first],
  ]) {
    for (const link of ['firsthand', 'answer', 'uncertain'])
      assert.equal(compare(notes, link), null)
    assert.equal(compare(notes, 'none')?.person, 'p1')
  }
})
test('source changes and unsupported quotations invalidate an earlier match', () => {
  assert.equal(
    clarify({ ...gap, version: 'p5' }, reading, [first], [credit]),
    null,
  )
  assert.equal(
    clarify(
      gap,
      reading,
      [{ ...first, quote: 'I heard about the picture.' }],
      [credit],
    ),
    null,
  )
  assert.equal(
    clarify(
      gap,
      { ...reading, pairs: { one: { link: 'firsthand', evidence: null } } },
      [first],
      [credit],
    ),
    null,
  )
  assert.equal(
    clarify(
      gap,
      {
        ...reading,
        pairs: { one: { link: 'firsthand', evidence: 'that picture' } },
      },
      [first],
      [credit],
    ),
    null,
  )
  assert.equal(questionKey(gap), questionKey({ ...gap, version: 'p5' }))
  assert.notEqual(questionKey(gap), questionKey({ ...gap, album: 'elsewhere' }))
})
test('only one opted-in linked member can receive the question, with no source notes attached', () => {
  for (const people of [
    [],
    [credit, credit],
    [{ ...credit, optedInMember: undefined }],
    [{ ...credit, album: 'elsewhere' }],
    [credit, { ...credit, person: 'p3' }],
    [{ ...credit, reachable: 'unavailable' as const }],
  ])
    assert.equal(questionFor(session, [request], people), null)
  for (const current of [
    { ...session, album: 'elsewhere' },
    { ...session, member: 'owner' },
    { ...session, accepting: false },
  ])
    assert.equal(questionFor(current, [request], [credit]), null)
  assert.deepEqual(
    questionFor(
      session,
      [
        request,
        {
          ...request,
          gap: { ...gap, topic: 'place' },
          prompt: 'A second question',
        },
      ],
      [credit],
    ),
    { key: questionKey(gap), version: 'p4', prompt: request.prompt },
  )
})

test('an old version cannot reopen a declined question, whichever arrives first', () => {
  const done = {
    ...request,
    gap: { ...gap, version: 'p5', status: 'dismissed' as const },
  }
  for (const cases of [
    [done, request],
    [request, done],
    [request, request],
  ])
    assert.equal(questionFor(session, cases, [credit]), null)
})

test('a verbatim quote from the wrong end of the call still fails', () => {
  const wrong = {
    ...first,
    setting: 'New York caller',
    quote: 'I called Mei from New York and hung up.',
  }
  const pair = {
    version: gap.version,
    pairs: { one: { link: 'firsthand', evidence: wrong.quote } },
  }
  assert.equal(
    clarify({ ...gap, setting: 'Toronto household' }, pair, [wrong], [credit]),
    null,
  )
  assert.equal(
    clarify(
      gap,
      pair,
      [{ ...wrong, setting: gap.setting, basis: 'quote' }],
      [credit],
    ),
    null,
  )
})
