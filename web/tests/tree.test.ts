import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { eventDate, orderChapters } from '../lib/timeline'
import { draftSchema, planDraft, type Draft } from '../lib/tree-draft'
import { action } from '../lib/actions'
import { allowChange, type Actor } from '../lib/access'
import { randomUUID } from 'node:crypto'

const family: Draft = {
  links: [
    { from: 'Ah Po', kind: 'parent', to: 'Mei' },
    { from: 'Mei', kind: 'parent', to: 'Ling' },
    { from: 'Ling', kind: 'sibling', to: 'Wai' },
  ],
}
test('date order uses the event even for decades and copies with unknown dates', () => {
  assert.equal(eventDate('summer 1977'), 19770000)
  assert.equal(eventDate('c. 1970s'), 19700000)
  assert.equal(eventDate('around ’77'), Infinity)
  assert.equal(eventDate('July 1996'), 19960700)
  assert.equal(eventDate('1984-12-31'), 19841231)
  assert.equal(eventDate('2003年1月9日'), 20030109)
  assert.equal(eventDate('no idea'), Infinity)
  assert.equal(eventDate(''), Infinity)
  assert.equal(eventDate('2026-99'), 20260000)
  const roles = ['', '2024–26', '1997', 'Early days', 'June 2015'].map(
    (period) => ({ period, id: period, title: 'Team', summary: '' }),
  )
  assert.deepEqual(
    orderChapters(roles).map((c) => c.period),
    ['1997', 'June 2015', '2024–26', '', 'Early days'],
  )
})
test('tree drafts preserve confirmed identities and reject contradicting relationships', () => {
  const parsed = draftSchema.parse(family)
  const plan = planDraft(parsed, [{ id: 'mei', name: 'MEI' }])
  assert.equal(plan.additions.length, 3)
  assert.equal(plan.matches.length, 4)
  assert.deepEqual(plan.matches[1], { id: 'mei', name: 'MEI' })
  assert.throws(
    () =>
      planDraft({
        links: [...parsed.links, { from: 'Ling', kind: 'parent', to: 'Ah Po' }],
      }),
    /own ancestor/,
  )
  assert.throws(
    () =>
      planDraft({
        links: [...parsed.links, { from: 'ling', kind: 'partner', to: 'wai' }],
      }),
    /conflicting/,
  )
  assert.throws(
    () => planDraft({ links: [{ from: ' Ann', kind: 'partner', to: 'ann' }] }),
    /different/,
  )
  assert.equal(
    planDraft({ links: [...parsed.links, ...parsed.links] }).additions.length,
    3,
  )
  assert.equal(
    draftSchema.safeParse({ links: Array(41).fill(parsed.links[0]) }).success,
    false,
  )
})
test('role checks deny changes by default and block creating a workplace genealogy', () => {
  const contributor: Actor = {
    label: 'Contributor',
    authority: 'contributor',
    member: randomUUID(),
    space: randomUUID(),
    kind: 'workplace',
  }
  const viewer: Actor = { ...contributor, authority: 'viewer' }
  const organizer: Actor = { ...contributor, authority: 'organizer' }
  const invite = action.parse({
    type: 'invite',
    authority: 'organizer',
    label: 'Bob',
  })
  const upload = action.parse({
    type: 'add',
    details: { title: 'First day', place: '', taken: '1998', caption: '' },
  })
  assert.throws(() => allowChange(contributor, invite))
  assert.throws(() => allowChange(organizer, invite))
  assert.throws(() => allowChange(viewer, upload))
  assert.doesNotThrow(() => allowChange(contributor, upload))
  assert.throws(() =>
    allowChange(
      organizer,
      action.parse({ type: 'disconnect', relationship: randomUUID() }),
    ),
  )
  assert.throws(() =>
    allowChange(
      contributor,
      action.parse({
        type: 'story',
        body: 'hello',
        question: randomUUID(),
        marker: null,
        narrator: 'Member',
        photo: randomUUID(),
      }),
    ),
  )
})
test('the offline MCP tools offer drafts, with no album read or write authority', async () => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', 'scripts/tree-mcp.ts'],
    env: {},
  })
  const client = new Client({ name: 'lifestory-test', version: '1.0.0' })
  try {
    await client.connect(transport)
    const { tools } = await client.listTools()
    assert.deepEqual(tools.map((t) => t.name).sort(), [
      'draft_family_tree',
      'draft_photo_metadata',
    ])
    const response = await client.callTool({
      name: 'draft_family_tree',
      arguments: { links: family.links },
    })
    assert.ok(!response.isError)
    if (response.content[0].type !== 'text') throw Error('Expected JSON')
    assert.deepEqual(JSON.parse(response.content[0].text), family)
    const bad = await client.callTool({
      name: 'draft_family_tree',
      arguments: {
        links: [...family.links, { from: 'Ling', kind: 'parent', to: 'Ah Po' }],
      },
    })
    assert.equal(bad.isError, true)
    const metadata = await client.callTool({
      name: 'draft_photo_metadata',
      arguments: {
        proposals: [
          {
            field: 'taken',
            value: '1984',
            source: 'inscription',
            quote: 'Yau Ma Tei · 1984',
          },
          {
            field: 'digitized',
            value: '2025',
            source: 'copy',
            quote: 'Scan made in 2025',
          },
          {
            field: 'taken',
            value: '2025',
            source: 'file',
            quote: 'Modified 2025',
          },
          {
            field: 'person',
            value: 'Yan',
            source: 'transcript',
            quote: 'Yan, look at this one.',
          },
        ],
      },
    })
    if (metadata.content[0].type !== 'text') throw Error('Expected a draft')
    const { suggestions, draft, question } = JSON.parse(
      metadata.content[0].text,
    )
    assert.deepEqual(
      draft.map((r: { field: string }) => r.field),
      ['taken', 'digitized'],
    )
    assert.equal(question, null)
    assert.equal(suggestions[0].caution, '')
    assert.equal(suggestions[1].caution, '')
    assert.match(suggestions[2].caution, /timestamp/)
    assert.match(suggestions[3].caution, /mention/)
  } finally {
    await client.close()
  }
})
