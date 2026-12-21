import test from 'node:test'
import assert from 'node:assert/strict'
import { photoDraft, photoDraftSchema } from '../lib/photo-draft'

const print = {
  field: 'taken',
  value: '1985',
  quote: 'Toronto · 1985',
  source: 'inscription',
} as const
const city = { ...print, field: 'place', value: 'Toronto' } as const
const scan = {
  field: 'digitized',
  value: '2016',
  quote: 'Scanned in 2016',
  source: 'copy',
} as const
const later = {
  field: 'taken',
  value: '1986',
  quote: 'I thought it was 1986',
  source: 'relative',
} as const

test('a dated print and scan become one evidence-backed draft without a review task', () => {
  const proposals = [print, print, city, scan]
  const result = photoDraft({ proposals })
  assert.deepEqual(result.draft, [print, city, scan])
  assert.equal(result.question, null)
  assert.equal(result.suggestions.length, 4)
  assert.deepEqual(
    photoDraft({ proposals, preserve: ['taken', 'place'] }).draft,
    [scan],
  )
})
test('one disagreement leaves the other details alone and a human correction stays settled', () => {
  const proposals = [print, later, scan, city]
  const result = photoDraft({ proposals })
  assert.deepEqual(result.draft, [city, scan])
  assert.deepEqual(result.question, {
    field: 'taken',
    prompt: 'When was the original photo taken?',
    options: ['1985', '1986'],
  })
  const again = photoDraft({ proposals, preserve: ['taken'] })
  assert.equal(again.question, null)
  assert.deepEqual(again.draft, [city, scan])
  assert.equal(again.suggestions.length, 4)
  const other = photoDraft({
    proposals: [
      ...proposals,
      { ...city, value: 'Hong Kong', quote: 'Hong Kong' },
    ],
  })
  assert.equal(other.question?.field, 'taken')
  assert.deepEqual(other.draft, [scan])
})
test('a name alone, approximate or inferred years and file timestamps do not create tags or questions', () => {
  for (const item of [
    { ...print, source: 'file' as const },
    { ...print, source: 'copy' as const },
    { ...print, quote: 'Toronto, around 1985' },
    { ...print, quote: 'Toronto, 1985, 1986' },
    { ...print, quote: 'Toronto, 1985?' },
    { ...print, quote: 'Toronto, 1985', value: 'June 4 1985' },
    { ...print, quote: 'Copied, 1985' },
    { ...city, quote: 'I lived in Toronto.' },
    {
      field: 'person' as const,
      value: 'Mei',
      source: 'transcript' as const,
      quote: 'Mei told me.',
    },
  ]) {
    const result = photoDraft({ proposals: [item] })
    assert.deepEqual(result.draft, [])
    assert.equal(result.question, null)
  }
  assert.ok(
    !photoDraftSchema.safeParse({
      proposals: [{ ...city, field: 'authority' }],
    }).success,
  )
  assert.ok(
    !photoDraftSchema.safeParse({ proposals: [{ ...print, confidence: 1 }] })
      .success,
  )
})
test('a copy before the original prevents both date guesses', () => {
  const result = photoDraft({
    proposals: [
      print,
      city,
      { ...scan, value: '1971', quote: 'Scanned in 1971' },
    ],
  })
  assert.deepEqual(result.draft, [city])
  assert.match(result.question?.prompt || '', /older/)
})
