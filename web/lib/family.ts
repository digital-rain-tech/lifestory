import type { Album, Clip, Marker, Person, Photo, Story } from './model'

import { byEvent } from './timeline'
import { connectRelatives, type Relative } from './kinship'
export type { Relative, Role } from './kinship'
export type Memory = { key: string; people: Person[] } & (
  | { photo: Photo; tag: Marker; story?: Story }
  | { clip: Clip }
  | { voice: Story }
)
export type Entry = {
  person: Person
  relatives: Relative[]
  memories: Memory[]
  portrait?: { photo: Photo; marker: Marker }
}
export type Family = Map<string, Entry>
export const treeURL = (id?: string) => (id ? '#tree/' + id : '#tree')

// Build once per album snapshot. Navigating the tree never reloads the graph.
export function familyIndex(album: Album): Family {
  const index: Family = new Map(
    album.people.map((person) => [
      person.id,
      { person, relatives: [], memories: [] },
    ]),
  )
  connectRelatives(index, album.relationships)
  const markers = new Map<string, Marker[]>()
  for (const m of album.markers) {
    if (!m.person_id || !index.has(m.person_id)) continue
    if (!markers.has(m.photo_id)) markers.set(m.photo_id, [])
    markers.get(m.photo_id)!.push(m)
  }
  const stories = new Map<string, Story[]>()
  for (const s of album.stories) {
    if (s.voice) {
      // A teller can be off camera. Being mentioned also does not imply
      // two people were together. Only explicit links go on a tree page.
      const ids = new Set(
        s.voice.cues.flatMap((c) => [c.speaker_id, c.subject_id]),
      )
      for (const id of ids)
        if (id)
          index.get(id)?.memories.push({ key: s.id, voice: s, people: [] })
      continue
    }
    const subject = s.marker_id ?? s.photo_id
    if (!subject) continue
    if (!stories.has(subject)) stories.set(subject, [])
    stories.get(subject)!.push(s)
  }
  for (const photo of album.photos) {
    const tags = markers.get(photo.id) ?? []
    const people = tags.map((m) => index.get(m.person_id!)!.person)
    for (const tag of tags) {
      const entry = index.get(tag.person_id!)!
      if (!entry.portrait || tag.pinned) entry.portrait = { photo, marker: tag }
      const about = [
        ...(stories.get(tag.id) ?? []),
        ...(stories.get(photo.id) ?? []),
      ]
      if (!about.length)
        entry.memories.push({ key: photo.id, photo, people, tag })
      for (const story of about)
        entry.memories.push({ key: story.id, photo, people, tag, story })
    }
  }
  for (const clip of album.clips) {
    const people = clip.people.flatMap((id) => index.get(id)?.person ?? [])
    for (const p of people)
      index.get(p.id)!.memories.push({ key: clip.id, clip, people })
  }
  const score = (m: Memory) =>
    'voice' in m
      ? 0
      : 'clip' in m
        ? 2
        : m.story?.audio_mime
          ? 0
          : m.story
            ? 1
            : 3
  const dated = (m: Memory) =>
    'photo' in m ? m.photo : 'clip' in m ? m.clip : { taken: '' }
  for (const e of index.values()) {
    e.memories.sort(
      (a, b) => byEvent(dated(a), dated(b)) || score(a) - score(b),
    )
  }
  return index
}

export function firstPerson(index: Family) {
  const weight = (e: Entry) =>
    (e.memories.length ? 10 : 0) +
    (e.portrait ? 5 : 0) +
    Math.min(e.relatives.length, 4)
  return [...index.values()].reduce<Entry | undefined>(
    (best, e) => (!best || weight(e) > weight(best) ? e : best),
    undefined,
  )
}

export type Stop = { personId?: string; key: string }
export type Tour = {
  stops: Stop[]
  at: number
  playing: boolean
  back?: string
}
export function tourStops(index: Family, start: string): Stop[] {
  // Prefer people who share a memory, then immediate relatives. A missing photo
  // never blocks the way to the next story. Include disconnected tagged groups.
  const stops: Stop[] = []
  const seen = new Set<string>()
  const featured = new Set<string>()
  for (const root of [start, ...index.keys()]) {
    if (seen.has(root)) continue
    const queue = new Set([root])
    for (const id of queue) {
      if (seen.has(id)) continue
      seen.add(id)
      const entry = index.get(id)
      if (!entry) continue
      const memory =
        entry.memories.find((m) => !featured.has(m.key)) ??
        entry.memories.find((m) => 'photo' in m)
      if (memory) {
        stops.push({ personId: id, key: memory.key })
        featured.add(memory.key)
        for (const p of memory.people) queue.add(p.id)
      }
      for (const r of entry.relatives) queue.add(r.person.id)
    }
  }
  return stops
}

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('')
    .toUpperCase()
