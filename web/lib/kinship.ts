import type { Person } from './model'

export const familyKinds = ['parent', 'partner', 'sibling'] as const
export type FamilyKind = (typeof familyKinds)[number]
export type Relationship = {
  id: string
  from_id: string
  to_id: string
  kind: FamilyKind
}
export type Role = FamilyKind | 'child'
export type Relative = { person: Person; role: Role; link: Relationship }
export type Kin = { person: Person; relatives: Relative[] }
export type Kinship = ReadonlyMap<string, Kin>

const priority = { parent: 0, partner: 1, child: 2, sibling: 3 }

export function connectRelatives(index: Kinship, links: Relationship[]) {
  for (const link of links) {
    const a = index.get(link.from_id),
      b = index.get(link.to_id)
    if (!a || !b) continue
    a.relatives.push({
      person: b.person,
      role: link.kind === 'parent' ? 'child' : link.kind,
      link,
    })
    b.relatives.push({ person: a.person, role: link.kind, link })
  }
  for (const entry of index.values())
    entry.relatives.sort(
      (a, b) =>
        priority[a.role] - priority[b.role] ||
        a.person.name.localeCompare(b.person.name, 'en'),
    )
}
