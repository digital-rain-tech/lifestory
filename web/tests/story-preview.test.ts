import assert from 'node:assert/strict'
import test from 'node:test'
import { storyPreview, type VisitAnalysis } from '../lib/story-preview'
import visit from '../scripts/phone-story/result.json'

test('the model preview omits both asides and ends in the pauses on the checked recording', () => {
  const before = structuredClone(visit)
  const result = storyPreview(visit.source, visit)
  assert.deepEqual(result, { from: 10916, to: 57548 })
  const selection = visit.lines.filter(
    (line) => Number(line[0]) >= result.from && Number(line[1]) <= result.to,
  )
  assert.match(JSON.stringify(selection), /響兩聲/)
  assert.doesNotMatch(JSON.stringify(selection), /蠟燭|生日蛋糕|唔好畀/)
  assert.deepEqual(visit, before)
})

test('unclear edges, unaccounted lines and a changed file leave manual selection available', () => {
  const selection = visit.selection
  const invalid: Partial<VisitAnalysis>[] = [
    { duration: 0 },
    { source: 'different' },
    { selection: null },
    { selection: { ...selection, first: 0 } },
    { selection: { ...selection, last: visit.lines.length } },
    { selection: { ...selection, first: 3.2 } },
    { selection: { ...selection, leftOut: [0, 1, 2, 18, 10] } },
    { selection: { ...selection, leftOut: [0, 1, 18] } },
    { speech: [] },
    { speech: [[0, 61150]] },
    {
      speech: [
        [0, 1000],
        [500, 1200],
      ],
    },
    { speech: visit.speech.map(([a, b]) => [a === 57956 ? 57400 : a, b]) },
    { lines: visit.lines.map(([a, b, t], i) => [a, b, i === 9 ? '' : t]) },
    { lines: visit.lines.map(([a, b, t], i) => [i === 4 ? NaN : a, b, t]) },
  ]
  for (const test of invalid)
    assert.equal(storyPreview(visit.source, { ...visit, ...test }), null)
})
