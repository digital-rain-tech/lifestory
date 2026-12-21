// A model can cite an earlier note, never a member, address or permission.
// Run on an authorized snapshot. Recompute on open and before a reply.
export type Gap = {
  album: string
  kind: 'family' | 'workplace'
  story: string
  topic: string
  // A recorded event and perspective, e.g. the Toronto household in those
  // years. A shared city by itself is not evidence of being present.
  setting: string
  version: string
  visibility: 'shared' | 'private'
  status: 'open' | 'answered' | 'dismissed' | 'removed'
  useful: boolean
}

export type SourceNote = {
  ref: string
  album: string
  person: string
  quote: string
  setting: string
  // A supported connection to this particular question, not just the story.
  basis: 'witness' | 'source' | 'quote' | 'mention' | 'relationship' | 'unknown'
  shared: boolean
  allowed: boolean
}

export type Correspondent = {
  album: string
  person: string
  reachable: 'member' | 'in-person' | 'unavailable'
  // Present only for an active adult contributor with a confirmed link who
  // has chosen to receive questions. A profile or a tag is insufficient.
  optedInMember?: string
}

export type Reading = {
  version: string
  pairs: Record<string, { link: string; evidence: string | null }>
}

export function questionKey(gap: Gap) {
  // A different phrasing, model or recipient must not reopen a closed question.
  return JSON.stringify([gap.album, gap.story, gap.topic])
}

export function evidenceFor(gap: Gap, notes: SourceNote[]) {
  if (
    gap.kind !== 'family' ||
    gap.visibility !== 'shared' ||
    gap.status !== 'open' ||
    !gap.useful ||
    !gap.version ||
    !gap.album ||
    !gap.story ||
    !gap.setting ||
    !gap.topic
  )
    return []
  return notes.filter(
    (n) =>
      n.album === gap.album &&
      n.setting === gap.setting &&
      n.ref &&
      n.person &&
      n.shared &&
      n.allowed &&
      n.quote.trim() &&
      (n.basis === 'witness' || n.basis === 'source'),
  )
}

export function clarify(
  gap: Gap,
  reading: Reading,
  notes: SourceNote[],
  directory: Correspondent[],
) {
  if (reading.version !== gap.version || !reading.pairs) return null
  const sources = evidenceFor(gap, notes)
  if (
    !sources.length ||
    new Set(sources.map((n) => n.ref)).size !== sources.length
  )
    return null
  // Reject incomplete runs, unsupported statements and possible answers.
  // A first-hand claim must quote the actual source in this exact version.
  const cited: SourceNote[] = []
  for (const note of sources) {
    if (!Object.hasOwn(reading.pairs, note.ref)) return null
    const pair = reading.pairs[note.ref]
    if (pair?.link === 'none') continue
    if (pair?.link !== 'firsthand' || pair.evidence !== note.quote) return null
    cited.push(note)
  }
  if (!cited.length) return null
  const { person, ref } = cited[0]
  // No arbitrary winner in a tie. Never fall through to a less likely person
  // just because they use the app, or send the same prompt to a whole branch.
  if (cited.some((n) => n.person !== person)) return null
  const people = directory.filter(
    (p) => p.person === person && p.album === gap.album,
  )
  if (people.length !== 1) return null
  const who = people[0]
  const question = { key: questionKey(gap), version: gap.version, person, ref }
  if (who.reachable === 'in-person' && !who.optedInMember)
    return { ...question, via: 'in-person' as const }
  if (who.reachable !== 'member' || !who.optedInMember) return null
  const member = who.optedInMember
  if (
    directory.some(
      (p) =>
        p.album === gap.album &&
        p.optedInMember === member &&
        p.person !== person,
    )
  )
    return null
  return { ...question, via: 'album' as const, member }
}

// Return at most one question to the right person. Never expose a list of
// candidates or the underlying evidence to a recipient.
export function questionFor(
  session: { album: string; member: string; accepting: boolean },
  requests: Array<{
    gap: Gap
    reading: Reading
    notes: SourceNote[]
    prompt: string
  }>,
  directory: Correspondent[],
) {
  if (!session.accepting || !session.member) return null
  // A stale duplicate of an answered or dismissed request must not win
  // through list order. Ambiguous snapshots require a fresh read.
  const current = new Map<string, (typeof requests)[number] | null>()
  for (const request of requests) {
    if (request.gap.album !== session.album) continue
    const key = questionKey(request.gap)
    current.set(key, current.has(key) ? null : request)
  }
  for (const request of current.values()) {
    if (!request) continue
    const { gap, reading, notes, prompt } = request
    if (!prompt.trim()) continue
    const next = clarify(gap, reading, notes, directory)
    if (next?.via === 'album' && next.member === session.member)
      return { key: next.key, version: next.version, prompt }
  }
  return null
}
