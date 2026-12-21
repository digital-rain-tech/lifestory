import type { Action } from './actions'
import type { Context } from './access'
import { InputError, type Person, type Relationship } from './model'
import { nameIndex, planDraft } from './tree-draft'

type Change = Extract<
  Action,
  { type: 'person' | 'connect' | 'disconnect' | 'importTree' }
>

export async function changeFamily({ sql, actor }: Context, change: Change) {
  const album = actor.space
  try {
    return await sql.begin(async (tx) => {
      // Serialize each reviewed batch with individual edits for this album.
      await tx`select pg_advisory_xact_lock(hashtextextended(${album}::text, 5487))`
      const create = async (name: string) => {
        const [person] = await tx<
          [Person]
        >`insert into lifestory.people (album_id,name)
          values (${album},${name}) returning id,name`
        return person
      }
      switch (change.type) {
        case 'person':
          return { id: (await create(change.name)).id }
        case 'disconnect': {
          const [row] = await tx`delete from lifestory.relationships
            where album_id=${album} and id=${change.relationship} returning id`
          if (!row)
            throw new InputError(
              'This connection is already gone. Refresh the tree.',
              409,
            )
          return { id: change.relationship }
        }
        case 'connect': {
          const target =
            'id' in change.relative
              ? change.relative.id
              : (await create(change.relative.name)).id
          if (target === change.person)
            throw new InputError('Choose two different people.')
          const [from, to] =
            change.role === 'child'
              ? [change.person, target]
              : [target, change.person]
          const kind = change.role === 'child' ? 'parent' : change.role
          await tx`insert into lifestory.relationships (album_id,from_id,to_id,kind)
            values (${album},${from},${to},${kind})`
          return { id: target }
        }
        case 'importTree': {
          const people = await tx<
            Person[]
          >`select id,name from lifestory.people where album_id=${album} for share`
          const relationships = await tx<
            Relationship[]
          >`select id,from_id,to_id,kind from lifestory.relationships where album_id=${album}`
          const { matches, additions } = planDraft(
            change.draft,
            people,
            relationships,
          )
          // A rename or a concurrent addition must never change a reviewed match.
          if (
            matches.length !== change.matches.length ||
            matches.some(
              (m, i) =>
                m.name !== change.matches[i].name ||
                m.id !== change.matches[i].id,
            ) ||
            additions.length !== change.draft.links.length
          )
            throw new InputError(
              'The tree has changed. Refresh and review this draft again.',
              409,
            )
          const missing = matches
            .filter((m) => !m.id)
            .map((m) => ({ album_id: album, name: m.name }))
          const added = missing.length
            ? await tx<
                Person[]
              >`insert into lifestory.people ${tx(missing)} returning id,name`
            : []
          const find = nameIndex([...people, ...added])
          const rows = additions.map(({ from, to, kind }) => ({
            album_id: album,
            from_id: find(from)!,
            to_id: find(to)!,
            kind,
          }))
          await tx`insert into lifestory.relationships ${tx(rows)}`
          return { id: rows[0].from_id }
        }
      }
    })
  } catch (err) {
    const { code, constraint_name } = err as {
      code?: string
      constraint_name?: string
    }
    if (code === '23505')
      throw new InputError(
        constraint_name === 'people_name'
          ? 'This name is already in the album. Choose the existing person or give them a distinct name.'
          : 'These two people are already connected. Remove their connection first to change it.',
        409,
      )
    if (code === '23514')
      throw new InputError(
        'This would make someone their own ancestor. Check the parent and child names.',
        409,
      )
    if (code === '23503')
      throw new InputError('Choose people from this album.', 400)
    throw err
  }
}
