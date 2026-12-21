import test from 'node:test'
import assert from 'node:assert/strict'
import { elapsed, timeLabel, passageIssue } from '../lib/passage'

test('passage times preserve fractional seconds and support an hour-long visit', () => {
  assert.equal(elapsed('1:03:22.6'), 3802.6)
  assert.equal(timeLabel(3802.6), '63:22.6')
  assert.equal(timeLabel(59.9999), '1:00')
  for (const s of [
    '',
    '00:60',
    '1:60:00',
    'NaN',
    '-1:00',
    '20:1',
    '1:02.00001',
  ]) {
    assert.ok(Number.isNaN(elapsed(s)))
  }
  assert.equal(passageIssue(10, 370, 3600), '')
  for (const v of [
    [10, 370.01, 3600],
    [10, 10, 11],
    [-1, 2, 5],
    [0, 2, 1],
    [0, Infinity, 0],
    [NaN, 11, 20],
  ] as const) {
    assert.ok(passageIssue(v[0], v[1], v[2]))
  }
})
