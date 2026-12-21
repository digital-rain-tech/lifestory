import type { Album, Story, VoiceCue } from './model'

type Sources = Pick<Album, 'people' | 'markers'>
export type ListenFor = 'all' | 'by' | 'about'
export const clockAt = (ms: number) =>
  Math.floor(ms / 60000) +
  ':' +
  String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')

// A spelling is a search term, never an identity claim. A linked credit
// follows a rename, a typed one keeps the spelling supplied by the teller.
export function credited(cue: VoiceCue, people: Album['people']): VoiceCue {
  const name = (id: string | null, typed: string) =>
    id ? (people.find((p) => p.id === id)?.name ?? '') : typed
  return {
    ...cue,
    speaker: name(cue.speaker_id, cue.speaker),
    subject: name(cue.subject_id, cue.subject),
  }
}
export function passages(album: Sources, story: Story) {
  if (story.voice?.cues.length)
    return story.voice.cues.map((c) => credited(c, album.people))
  const tag = album.markers.find((m) => m.id === story.marker_id)
  return [
    credited(
      {
        at_ms: 0,
        speaker: story.narrator,
        speaker_id: null,
        subject: '',
        subject_id: tag?.person_id ?? null,
      },
      album.people,
    ),
  ]
}
export function activeCue(cues: VoiceCue[], at: number) {
  return cues.findLast((c) => c.at_ms <= at) ?? cues[0]
}
export function cueLabel(cue: VoiceCue) {
  if (cue.speaker_id && cue.speaker_id === cue.subject_id)
    return cue.speaker + ' telling their own story'
  return [cue.speaker + ' speaking', cue.subject && 'About ' + cue.subject]
    .filter(Boolean)
    .join(' · ')
}
export function matchingVoices(
  album: Pick<Album, 'people' | 'markers' | 'stories'>,
  term: string,
  filter: ListenFor,
) {
  const query = term.trim().toLocaleLowerCase()
  const matches = (value: string) =>
    !!value && value.toLocaleLowerCase().includes(query)
  // Searching for Mei should take the listener to her voice even if
  // somebody talks about her earlier on the same recording.
  type Match = { story: Story; cue: VoiceCue }
  const told: Match[] = []
  const about: Match[] = []
  for (const story of album.stories) {
    if (!story.audio_mime) continue
    const cues = passages(album, story)
    const voice = filter !== 'about' && cues.find((c) => matches(c.speaker))
    if (voice) told.push({ story, cue: voice })
    else if (filter !== 'by') {
      const cue = cues.find((c) => matches(c.subject))
      if (cue) about.push({ story, cue })
    }
  }
  return [...told, ...about]
}
export function voiceSummary(album: Sources, story: Story) {
  const cues = passages(album, story)
  return {
    narrator: cues[0].speaker,
    about: cues[0].subject || null,
    body: [
      story.body,
      cues.length > 1
        ? cues.map((c) => clockAt(c.at_ms) + ' · ' + cueLabel(c)).join('\n')
        : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
  }
}

// Two voices can be a few generations apart. Show a short path of
// recorded relationships without adding those relatives to the credits.
function connection(
  from: string,
  to: string,
  relationships: Album['relationships'],
) {
  const paths = new Map<string, Album['relationships']>([[from, []]])
  for (let depth = 0; depth < 3; depth++) {
    for (const link of relationships) {
      const [id, next] = paths.has(link.from_id)
        ? [link.from_id, link.to_id]
        : [link.to_id, link.from_id]
      const path = paths.get(id)
      if (path?.length !== depth || paths.has(next)) continue
      const found = [...path, link]
      if (next === to) return found
      paths.set(next, found)
    }
  }
  return []
}

// Keep the same layout through the whole recording. A branch with no
// known links needs no tree control.
export function listeningTree(
  cues: VoiceCue[],
  relationships: Album['relationships'],
) {
  const starts = new Map<string, number>()
  for (const cue of cues)
    if (cue.speaker_id && !starts.has(cue.speaker_id))
      starts.set(cue.speaker_id, cue.at_ms)
  const ids = new Set(
    cues
      .flatMap((c) => [c.speaker_id, c.subject_id])
      .filter((id): id is string => !!id),
  )
  let links = relationships.filter(
    (r) => ids.has(r.from_id) && ids.has(r.to_id),
  )
  if (ids.size === 2 && !links.length) {
    const [from, to] = ids
    links = connection(from, to, relationships)
  }
  const children = new Map<string, string[]>()
  const linked = new Set<string>(),
    below = new Set<string>()
  for (const r of links) {
    linked.add(r.from_id)
    linked.add(r.to_id)
    if (r.kind !== 'parent') continue
    const list = children.get(r.from_id) ?? []
    if (!below.has(r.to_id)) list.push(r.to_id)
    children.set(r.from_id, list)
    below.add(r.to_id)
  }
  const roots = [...linked].filter((id) => !below.has(id))
  return { roots, children, links, starts }
}
