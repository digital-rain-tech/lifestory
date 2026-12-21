import type { Album, Chapter, Clip, Photo } from './model'

// The approximate year belongs to the event, never to the upload or scan.
// Keep the original wording for display. Do not infer a century from two digits.
const months = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
]
export function eventDate(label: string) {
  const match = /(?<!\d)((?:1[0-9]|20|21)\d{2})(?!\d)/.exec(label)
  if (!match) return Infinity
  const after = label.slice(match.index + 4)
  const numeric =
    /^(?:[-/.]|年)(0?[1-9]|1[0-2])(?:(?:[-/.]|月)(0?[1-9]|[12]\d|3[01]))?(?!\d)/.exec(
      after,
    )
  const word = label
    .toLowerCase()
    .match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/)
  const month = numeric
    ? Number(numeric[1])
    : word
      ? months.indexOf(word[1]) + 1
      : 0
  return Number(match[1]) * 10000 + month * 100 + Number(numeric?.[2] ?? 0)
}
export function byEvent(a: Pick<Photo, 'taken'>, b: Pick<Photo, 'taken'>) {
  const x = eventDate(a.taken),
    y = eventDate(b.taken)
  return x === y ? 0 : x - y
}
export function orderChapters(chapters: Chapter[]) {
  return [...chapters].sort((a, b) =>
    byEvent({ taken: a.period }, { taken: b.period }),
  )
}
export type Moment =
  { photo: Photo; clip?: never } | { clip: Clip; photo?: never }
export function timeline(album: Album) {
  const all: Moment[] = [
    ...album.photos.map((photo) => ({ photo })),
    ...album.clips.map((clip) => ({ clip })),
  ]
  const order = new Map(orderChapters(album.chapters).map((c, i) => [c.id, i]))
  const rank = (chapter: string | null) =>
    chapter ? (order.get(chapter) ?? order.size) : order.size
  return all.sort((a, b) => {
    const x = a.photo ?? a.clip,
      y = b.photo ?? b.clip
    return rank(x.chapter_id) - rank(y.chapter_id) || byEvent(x, y)
  })
}
export function together(album: Album, moment: Moment) {
  const ids = moment.clip
    ? moment.clip.people
    : album.markers
        .filter((x) => x.photo_id === moment.photo.id)
        .map((x) => x.person_id)
  return album.people.filter((p) => ids.includes(p.id))
}
