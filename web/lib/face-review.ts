import type { FaceDecision } from './actions'
import { InputError, type Album, type Marker } from './model'

export type FaceAlbum = Pick<
  Album,
  'markers' | 'people' | 'questions' | 'stories' | 'photos'
>
export type Change = Exclude<FaceDecision, { kind: 'undo' }>
export type FaceState = {
  id: string
  person_id: string | null
  pinned: boolean
  excluded: string[]
}
export function assignment(face: Marker): FaceState {
  return {
    id: face.id,
    person_id: face.person_id,
    pinned: !!face.pinned,
    excluded: face.excluded ?? [],
  }
}

// Use the same fallback in the tree, people list, and change preview.
// Photo order is newest addition first, regardless of the face's x position.
export function appearances(
  album: Pick<FaceAlbum, 'photos' | 'markers'>,
  person: string,
) {
  const matches = album.markers.filter((face) => face.person_id === person)
  const byPhoto = new Map(matches.map((m) => [m.photo_id, m]))
  const faces = album.photos.flatMap((p) => byPhoto.get(p.id) ?? [])
  return faces.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
}

export function attached(
  album: Pick<FaceAlbum, 'stories' | 'questions'>,
  id: string,
) {
  return {
    stories: album.stories.filter((s) => s.marker_id === id),
    questions: album.questions.filter((q) => q.marker_id === id),
  }
}

export function previewFace(album: FaceAlbum, decision: Change) {
  const face = album.markers.find((m) => m.id === decision.marker)
  if (!face)
    throw new InputError('That face has changed. Reopen the photo.', 409)
  const original = assignment(face)
  let after: FaceState[]
  if (decision.kind === 'portrait') {
    if (!face.person_id || face.pinned)
      throw new InputError(
        'Choose a different named face for the portrait.',
        409,
      )
    const pin = album.markers.find(
      (m) => m.person_id === face.person_id && m.pinned,
    )
    after = pin ? [{ ...assignment(pin), pinned: false }] : []
    after.push({ ...original, pinned: true })
  } else {
    const to = decision.person
    if (to !== null && !album.people.some((p) => p.id === to))
      throw new InputError('Choose someone in this album.', 409)
    if (to === original.person_id)
      throw new InputError('This face already has that name.', 409)
    const excluded = new Set(original.excluded)
    if (decision.kind === 'reject') {
      if (face.person_id || excluded.has(decision.person))
        throw new InputError('Review this suggestion again.', 409)
      excluded.add(decision.person)
      after = [{ ...original, excluded: [...excluded].sort() }]
    } else {
      const refs = attached(album, face.id)
      if (refs.questions.length || refs.stories.length)
        throw new InputError(
          'This face has a linked story or question. Keep its name until the family can review those links.',
          409,
        )
      if (
        to !== null &&
        album.markers.some(
          (m) => m.photo_id === face.photo_id && m.person_id === to,
        )
      )
        throw new InputError(
          'That person already has a face in this photo. Check both faces first.',
          409,
        )
      if (original.person_id) excluded.add(original.person_id)
      if (to) excluded.delete(to)
      after = [
        {
          ...original,
          person_id: to,
          pinned: false,
          excluded: [...excluded].sort(),
        },
      ]
    }
  }
  const before = after.map((change) =>
    assignment(album.markers.find((m) => m.id === change.id)!),
  )
  const markers = album.markers.map((m) => ({
    ...m,
    ...after.find((change) => change.id === m.id),
  }))
  const people = new Set(
    [...before, ...after]
      .map((change) => change.person_id)
      .filter((id): id is string => id !== null),
  )
  const impacts = [...people].map((id) => {
    const from = appearances(album, id)
    const to = appearances({ ...album, markers }, id)
    return {
      id,
      name: album.people.find((p) => p.id === id)!.name,
      from: from.length,
      to: to.length,
      oldPortrait: from[0],
      newPortrait: to[0],
    }
  })
  return { before, after, impacts, markers }
}
