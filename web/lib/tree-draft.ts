import { z } from 'zod'
import {
  familyKinds,
  InputError,
  name,
  type Person,
  type Relationship,
} from './model'

// "from" is the parent of "to". Partner and sibling are symmetric.
// The same small document can be written by hand or prepared by the local MCP tool.
export const draftSchema = z.strictObject({
  links: z
    .array(
      z.strictObject({
        from: name,
        kind: z.enum(familyKinds),
        to: name,
      }),
    )
    .min(1)
    .max(40),
})
export type Draft = z.infer<typeof draftSchema>
export const displayKind = {
  parent: 'is a parent of',
  child: 'is a child of',
  sibling: 'is a sibling of',
  partner: 'is a partner of',
}
const key = (value: string) => value.trim().toLowerCase()
const pair = (a: string, b: string) => JSON.stringify([a, b].sort())

export function planDraft(
  draft: Draft,
  people: Person[] = [],
  relationships: Relationship[] = [],
) {
  const known = new Map(people.map((p) => [key(p.name), p]))
  const requested = new Map<string, { name: string; id: string | null }>()
  const pairs = new Map<string, { from: string; kind: string }>()
  const children = new Map<string, string[]>()
  function record(from: string, to: string, kind: string) {
    pairs.set(pair(from, to), { from, kind })
    if (kind !== 'parent') return
    const list = children.get(from) ?? []
    list.push(to)
    children.set(from, list)
  }
  for (const r of relationships) record(r.from_id, r.to_id, r.kind)
  function resolve(value: string) {
    const k = key(value)
    const existing = known.get(k)
    if (!requested.has(k))
      requested.set(k, existing ?? { name: value, id: null })
    return existing?.id ?? 'new:' + k
  }
  const additions: Draft['links'] = []
  for (const item of draft.links) {
    const from = resolve(item.from),
      to = resolve(item.to)
    if (from === to) throw new InputError('Choose two different people.')
    const previous = pairs.get(pair(from, to))
    if (previous) {
      if (
        previous.kind !== item.kind ||
        (item.kind === 'parent' && previous.from !== from)
      )
        throw new InputError(
          'There are conflicting relationships between ' +
            item.from +
            ' and ' +
            item.to +
            '.',
          409,
        )
      continue
    }
    if (item.kind === 'parent') {
      const seen = new Set([to])
      for (const id of seen) {
        if (id === from)
          throw new InputError(
            'This would make someone their own ancestor. Check the parent and child names.',
            409,
          )
        for (const child of children.get(id) ?? []) seen.add(child)
      }
    }
    record(from, to, item.kind)
    additions.push(item)
  }
  return { matches: [...requested.values()], additions }
}

export function nameIndex(people: Person[]) {
  const map = new Map(people.map((p) => [key(p.name), p.id]))
  return (name: string) => map.get(key(name))
}
