import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Album, Story, VoiceCue } from '../lib/model'
import {
  activeCue,
  passages,
  matchingVoices,
  voiceSummary,
  listeningTree,
} from '../lib/voice-credits'
import { familyIndex, tourStops } from '../lib/family'

const cue = (
  at_ms: number,
  speaker_id: string,
  subject_id: string,
): VoiceCue => ({ at_ms, speaker_id, subject_id, subject: '', speaker: '' })
const story: Story = {
  id: 'recording',
  photo_id: null,
  marker_id: null,
  question_id: null,
  narrator: 'Uncle Wai',
  body: 'From a cassette',
  audio_mime: 'audio/mpeg',
  created_at: '2000-01-01',
  voice: {
    version: 'v1',
    duration_ms: 10000,
    cues: [
      cue(0, 'wai', 'mei'),
      cue(3500, 'wai', 'ling'),
      cue(5500, 'mei', 'wai'),
    ],
  },
}
const album: Album = {
  id: 'local',
  kind: 'family',
  title: 'Fiction',
  access: { authority: 'viewer', label: 'Guest', member: 'a', space: 'local' },
  dedication: '',
  people: [
    { id: 'mei', name: 'Mei' },
    { id: 'wai', name: 'Wai' },
    { id: 'ling', name: 'Ah Ling' },
  ],
  relationships: [
    { id: 'm', kind: 'parent', from_id: 'mei', to_id: 'wai' },
    { id: 'l', kind: 'parent', from_id: 'mei', to_id: 'ling' },
  ],
  spaces: [],
  markers: [],
  photos: [],
  clips: [],
  questions: [],
  stories: [story],
  chapters: [],
  members: [],
}

test('search takes a listener to the right person and moment without double counting a recording', () => {
  assert.equal(matchingVoices(album, 'Mei', 'all').length, 1)
  assert.equal(matchingVoices(album, 'Mei', 'all')[0].cue.at_ms, 5500)
  assert.equal(matchingVoices(album, ' mei ', 'by')[0].cue.at_ms, 5500)
  assert.equal(matchingVoices(album, 'Mei', 'about')[0].cue.at_ms, 0)
  assert.equal(matchingVoices(album, 'Wai', 'about')[0].cue.at_ms, 5500)
  assert.equal(matchingVoices(album, 'Ah Ling', 'by').length, 0)
  assert.equal(matchingVoices(album, 'Ling', 'about')[0].cue.at_ms, 3500)
  const list = passages(album, story)
  assert.equal(activeCue(list, 3499).subject, 'Mei')
  assert.equal(activeCue(list, 3500).speaker, 'Wai')
  assert.equal(activeCue(list, 3500).subject, 'Ah Ling')
  assert.equal(activeCue(list, 5500).speaker, 'Mei')
  assert.equal(activeCue(list, 820).speaker, 'Wai')
  const branch = listeningTree(list, album.relationships)
  assert.deepEqual(branch.roots, ['mei'])
  assert.deepEqual(branch.children.get('mei'), ['wai', 'ling'])
  assert.deepEqual(Array.from(branch.starts), [
    ['wai', 0],
    ['mei', 5500],
  ])
})

test('All puts the voice first and keeps a second recording about the same person', () => {
  const other = {
    ...story,
    id: 'second',
    voice: { ...story.voice!, cues: [cue(0, 'ling', 'mei')] },
  }
  const all = { ...album, stories: [other, story] }
  const starts = (term: string) =>
    matchingVoices(all, term, 'all').map(({ story, cue }) => [
      story.id,
      cue.at_ms,
    ])
  assert.deepEqual(starts('Mei'), [
    ['recording', 5500],
    ['second', 0],
  ])
  assert.deepEqual(starts(''), [
    ['second', 0],
    ['recording', 0],
  ])
})

test('a grandparent can be connected through an uncredited relative without giving them a voice', () => {
  const links: Album['relationships'] = [
    ...album.relationships,
    { id: 'y', kind: 'parent', from_id: 'ling', to_id: 'yan' },
    { id: 's', kind: 'parent', from_id: 'yan', to_id: 'sam' },
  ]
  const cues = [cue(0, 'sam', 'mei')]
  const branch = listeningTree(cues, links)
  assert.deepEqual(branch.roots, ['mei'])
  assert.deepEqual(branch.children.get('mei'), ['ling'])
  assert.deepEqual(branch.children.get('ling'), ['yan'])
  assert.deepEqual(branch.children.get('yan'), ['sam'])
  assert.deepEqual(Array.from(branch.starts), [['sam', 0]])
  assert.equal(listeningTree(cues, album.relationships).links.length, 0)
  assert.equal(listeningTree([cue(0, 'sam', 'wai')], links).links.length, 0)
  assert.equal(listeningTree([cue(0, 'sam', 'sam')], links).links.length, 0)
})

test('a typed narrator can be found by name without becoming a tree link', () => {
  const spoken = {
    ...story,
    voice: null,
    narrator: 'Mei',
    body: 'Wai said “hello”.',
  }
  const copy = { ...album, stories: [spoken] }
  assert.equal(matchingVoices(copy, 'mei', 'by').length, 1)
  assert.equal(matchingVoices(copy, 'Wai', 'by').length, 0)
  assert.equal(matchingVoices(copy, 'Mei', 'about').length, 0)
  assert.equal(familyIndex(copy).get('mei')!.memories.length, 0)
})

test('an illustration, a face in it and a person mentioned on tape remain separate', () => {
  const picture = {
    id: 'kitchen',
    title: 'Kitchen',
    place: '',
    source: '',
    taken: '1985',
    created_at: '2026-01-01',
    width: 40,
    height: 40,
    digitized: '',
    format: 'scan' as const,
    caption: '',
    chapter_id: null,
  }
  const illustrated = {
    ...album,
    people: [...album.people, { id: 'visitor', name: 'Visitor' }],
    photos: [picture],
    markers: [
      { id: 'one', photo_id: 'kitchen', person_id: 'visitor', x: 0.2, y: 0.2 },
    ],
    stories: [{ ...story, photo_id: 'kitchen' }],
  }
  const index = familyIndex(illustrated)
  assert.deepEqual(
    index.get('visitor')!.memories.map((m) => m.key),
    ['kitchen'],
  )
  assert.equal(index.get('mei')!.portrait, undefined)
  assert.equal(index.get('mei')!.memories.length, 1)
  assert.deepEqual(index.get('mei')!.memories[0].people, [])
  assert.equal(
    tourStops(index, 'mei').filter((s) => s.key === story.id).length,
    1,
  )
  assert.equal(matchingVoices(illustrated, 'Visitor', 'all').length, 0)
  const output = voiceSummary(illustrated, story)
  assert.equal(output.narrator, 'Wai')
  assert.match(output.body, /0:05 · Mei speaking · About Wai/)
  assert.doesNotMatch(output.body, /Visitor/)
})
