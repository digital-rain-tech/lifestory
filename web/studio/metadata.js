// One review rule for both the offline MCP draft and the fictional example.
// Evidence describes what a source says. It never grants a role or changes a tag.
/** @typedef {{field:string, value:string, source:string, quote:string}} Suggestion */
/** @param {Suggestion} item */
function caution({ field, source, quote, value }) {
  if (source === 'file')
    return 'A file timestamp alone cannot date the original or its copy.'
  if (field === 'digitized' && source !== 'copy')
    return 'Check the record of when the print was copied.'
  if (source === 'copy' && field !== 'digitized')
    return 'The copy record can only date the copy.'
  if (field === 'taken' || field === 'digitized') {
    const years = value.match(/\b[12]\d{3}\b/g)
    const quoted = new Set(quote.match(/\b[12]\d{3}\b/g))
    if (!years || years.some((year) => !quoted.has(year)))
      return 'Ask someone who was there about the date.'
  }
  if (
    (field === 'person' || field === 'place') &&
    !quote.toLowerCase().includes(value.toLowerCase())
  )
    return 'Check the name against the original words.'
  if (field === 'person')
    return 'A mention does not establish who appears in a photo.'
  return ''
}
/** @param {Suggestion[]} proposals */
export function reviewSuggestions(proposals) {
  const rows = proposals.map((item) => ({ ...item, caution: caution(item) }))
  return rows.map((row) => {
    const conflict =
      row.field !== 'person' &&
      !row.caution &&
      rows.some(
        (other) =>
          !other.caution &&
          other.field === row.field &&
          other.value.toLowerCase() !== row.value.toLowerCase(),
      )
    return conflict
      ? { ...row, caution: 'Sources disagree. Keep both accounts for review.' }
      : row
  })
}

// The editable draft is separate from anything a relative has entered.
// Keep every original proposal as evidence, even when there is nothing to ask.
/** @param {Suggestion[]} proposals @param {string[]} [preserve] */
export function preparePhoto(proposals, preserve = []) {
  const suggestions = reviewSuggestions(proposals)
  const draft = []
  /** @type {{field:string, prompt:string, options:string[]}|null} */
  let question = null
  const prompts = {
    taken: 'When was the original photo taken?',
    place: 'Where was this photo taken?',
    digitized: 'When was this print copied?',
  }
  for (const field of ['taken', 'place', 'digitized', 'title', 'caption']) {
    if (preserve.includes(field)) continue
    const evidence = proposals.filter(
      (row) => row.field === field && !caution(row),
    )
    if (!evidence.length) continue
    const values = new Map(
      evidence.map((row) => [normal(row.value), row.value]),
    )
    if (values.size > 1) {
      if (!question && Object.hasOwn(prompts, field))
        question = {
          field,
          prompt: prompts[field],
          options: Array.from(values.values()),
        }
      continue
    }
    // One supported value, possibly repeated in several copies. A quotation
    // containing a year somewhere is insufficient to date an event.
    const suggested = evidence.find(direct)
    if (suggested) draft.push({ ...suggested })
  }
  const taken = draft.find((x) => x.field === 'taken')
  const copy = draft.find((x) => x.field === 'digitized')
  if (taken && copy && Number(taken.value) > Number(copy.value)) {
    question = {
      field: 'taken',
      prompt:
        'The copy appears older than the original. When was this photo taken?',
      options: [],
    }
    return {
      draft: draft.filter((row) => row !== taken && row !== copy),
      question,
      suggestions,
    }
  }
  return { draft, question, suggestions }
}

/** @param {string} s */
function normal(s) {
  return s.normalize('NFC').trim().toLowerCase()
}

/** @param {Suggestion} item */
function direct({ field, source, value, quote }) {
  const v = normal(value)
  const q = normal(quote)
  if (!v || v.length > 120) return false
  if (field === 'digitized')
    return (
      source === 'copy' &&
      /^[12]\d{3}$/.test(v) &&
      new RegExp(
        '^(?:(?:scan made|scanned|copied|photographed the print) (?:in )?)?' +
          v +
          '[.]?$',
      ).test(q)
    )
  if (field === 'title' || field === 'caption')
    return (source === 'caption' || source === 'inscription') && q === v
  if (source !== 'inscription' && source !== 'caption') return false
  // Only plain labels, with no range, uncertain wording or competing year.
  // Leave free text, including recollections, available as written.
  if (
    /[?？~≈]|\b(?:not|or|maybe|about|around|roughly|probably|possibly|circa|before|after|scan(?:ned)?|copy|copied|posted|digitized|uploaded)\b/i.test(
      q,
    )
  )
    return false
  const labels = q.split(/[,·\n]/u).map(normal)
  if (!labels.includes(v)) return false
  if (field === 'taken')
    return /^[12]\d{3}$/.test(v) && q.match(/[12]\d{3}/g)?.length === 1
  return field === 'place' && !/\d/u.test(v)
}
