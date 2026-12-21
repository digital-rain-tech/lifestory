// One version per detail. A correction to the city can't roll back the date.
export const fields = ['title', 'taken', 'place'] as const
export type Field = (typeof fields)[number]
export const fieldNames = { title: 'Title', taken: 'Date', place: 'Place' }
export const fieldLimit = (field: Field) => (field === 'taken' ? 64 : 120)

export type Revision = {
  field: Field
  version: number
  based_on: number
  kind: 'change' | 'alternative' | 'merge' | 'undo'
  before: string
  value: string
  author: string
  created_at: string
}
export type Heads = Partial<Record<Field, { version: number; open: boolean }>>
export type SharedPhoto = Record<Field, string> & { id: string; heads?: Heads }
export type Correction = {
  field: Field
  base: number
  kind: Revision['kind']
  value: string
}

export function corrections(
  photo: SharedPhoto,
  next: Record<Field, string>,
): Correction[] {
  return fields.flatMap((field) => {
    const value = next[field].trim()
    return value === photo[field]
      ? []
      : [
          {
            field,
            value,
            kind: 'change' as const,
            base: photo.heads?.[field]?.version ?? 0,
          },
        ]
  })
}

// Don't present the most recent agreed value as settled during a tour.
export function shownDetail(photo: SharedPhoto, field: Field) {
  const value = photo[field]
  if (!photo.heads?.[field]?.open) return value
  if (!value) return fieldNames[field] + ' uncertain'
  return value.endsWith('?') ? value : value + '?'
}

export function earlierValues(revisions: Revision[], current: Revision) {
  if (current.kind === 'alternative') return []
  const values = new Set<string>()
  for (const rev of revisions) {
    if (rev.field === current.field) {
      values.add(rev.value)
      values.add(rev.before)
    }
  }
  // Undo already offers the previous value. An older value can be brought
  // back as a normal new correction, subject to the same conflict rules.
  values.delete(current.value)
  values.delete(current.before)
  return Array.from(values)
}

export function inQuestion(photo: SharedPhoto) {
  return fields.filter((key) => photo.heads?.[key]?.open)
}

// A run of alternative values ends when someone explicitly combines them.
// The last agreed value is also a choice, including the original upload.
export function choices(revisions: Revision[], field: Field) {
  const recent = revisions
    .filter((r) => r.field === field)
    .sort((a, b) => b.version - a.version)
  if (recent[0]?.kind !== 'alternative') return []
  const values: { author: string; value: string }[] = []
  for (const r of recent) {
    values.push({ author: r.author, value: r.value })
    if (r.kind !== 'alternative') return values.reverse()
  }
  values.push({ author: 'Original entry', value: recent[0].before })
  return values.reverse()
}

export function comparisonName(fields: Field[]) {
  if (fields.length === 1)
    return 'Compare ' + fieldNames[fields[0]].toLowerCase() + 's'
  return 'Compare details'
}

export function yearOptions(values: { value: string }[]) {
  const years = values.map((v) => v.value).sort()
  return years.length === 2 && years.every((s) => /^\d{4}$/.test(s))
    ? years.join(' or ')
    : null
}
