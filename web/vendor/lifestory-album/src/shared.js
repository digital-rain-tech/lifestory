/** @typedef {import('./types.js').CopyType} CopyType */
/** @typedef {import('./types.js').Item} Item */
/** @typedef {import('./types.js').PhotoItem} PhotoItem */

/** @type {Record<CopyType, string>} */
export const copyLabels = {
  unknown: 'Not sure',
  original: 'Original digital photo',
  scan: 'Scanned print',
  rephoto: 'Photo of a print',
}

// The extracted page has no app, connection, or trusted HTML inputs.
// Only generated relative paths and section numbers become URLs.
/** @param {string} text */
export function escape(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/** @param {string} value */
export function date(value) {
  return new Date(value).toISOString().slice(0, 10)
}

/** @param {Item} m */
export function details(m) {
  return [
    m.taken,
    m.place,
    m.kind === 'photo' && m.format !== 'unknown' && m.format !== 'original'
      ? [copyLabels[m.format], m.digitized].filter(Boolean).join(' · ')
      : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/** @param {PhotoItem} m */
export function unanswered(m) {
  return m.questions.filter((q) => !q.answered)
}
