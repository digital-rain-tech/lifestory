import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { statSync } from 'node:fs'
import {
  ageIn,
  cover,
  ids,
  kin,
  memories,
  pages,
  people,
  places,
} from '../lib/ah-ling'
import { notes } from '../lib/voice-notes'
import { ringLayout } from '../lib/rings'

test('each stop has one unbroken voice note and face positions on the original print', () => {
  assert.equal(pages.length, 15)
  assert.equal(new Set(pages.map((p) => p.id)).size, pages.length)
  assert.equal(Object.keys(notes).length, pages.length)
  assert.deepEqual(
    new Set(pages.map((p) => p.place)),
    new Set(Object.keys(places)),
  )
  for (const [i, p] of pages.entries()) {
    const n = notes[p.id]
    assert.equal(n.at, i ? notes[pages[i - 1].id].end : 0)
    assert.ok(n.end > n.at + 8)
    assert.match(n.text, /[\p{Script=Han}]/u)
    assert.ok(n.quote === undefined || (n.quote > n.at && n.quote < n.end))
    assert.ok(statSync('public/ah-ling/' + p.id + '.webp').size > 50000)
    assert.ok(!i || pages[i - 1].year <= p.year)
    assert.equal(p.tags.length, new Set(p.tags.map((t) => t[0])).size)
    for (const [id, x, y, z] of p.tags) {
      assert.ok(
        people[id].born <= p.year &&
          x >= 0 &&
          y >= 0 &&
          x <= 1 &&
          y <= 1 &&
          z > 1,
      )
    }
  }
  assert.deepEqual(
    memories('ling').map((p) => ageIn('ling', p)),
    [
      'Baby',
      'Age 7',
      'Age 16',
      'Age 21',
      'Age 21',
      'Age 22',
      'Age 33',
      'Age 40',
      'Age 53',
      'Age 62',
    ],
  )
  assert.equal(cover.year, 1984)
  assert.equal(
    kin.get('yeh')!.relatives.filter((p) => p.role === 'partner').length,
    3,
  )
  assert.equal(
    kin.get('yeh')!.relatives.filter((p) => p.role === 'child').length,
    7,
  )
  assert.equal(memories('yu').length, 0)
})

test('the tree reaches every person and pages every direct relative at phone and desktop sizes', () => {
  const reached = new Set(['ling'])
  for (const id of reached)
    for (const r of kin.get(id)!.relatives) reached.add(r.person.id)
  assert.equal(reached.size, ids.length)
  for (const focus of kin.values())
    for (const width of [268, 320, 357, 358, 400, 525, 540, 700]) {
      const seen = new Set()
      const layout = ringLayout(kin, focus, 0, width)
      for (let page = 0; page < layout.pages; page++) {
        const { nodes } = ringLayout(kin, focus, page, width)
        assert.equal(
          new Set(nodes.map((n) => n.member.person.id)).size,
          nodes.length,
        )
        for (const n of nodes) {
          assert.ok(n.x > 50 && n.x < 950 && n.y > 50 && n.y < 950)
          if (!n.via) seen.add(n.member.person.id)
          assert.notEqual(n.member.person.id, focus.person.id)
        }
      }
      assert.deepEqual(seen, new Set(focus.relatives.map((r) => r.person.id)))
    }
})
