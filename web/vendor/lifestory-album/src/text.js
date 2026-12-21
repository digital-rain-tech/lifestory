import { date, details, unanswered } from './shared.js'

/** @typedef {import('./types.js').AlbumFile} AlbumFile */
/** @typedef {import('./types.js').Message} Message */

/**
 * Plain-text copy of the album, CRLF line endings, for messages.txt.
 * @param {AlbumFile} book
 */
export function renderText(book) {
  const lines = [
    book.title,
    book.dedication,
    '',
    'Open index.html in the extracted folder to see the photos and play the recordings.',
  ]
  /** @param {Message} m */
  const add = (m) => {
    lines.push('', [m.narrator, date(m.created_at)].join(' · '))
    if (m.about) lines.push('About ' + m.about)
    if (m.question) lines.push(m.question)
    if (m.body) lines.push(m.body)
    if (m.recording) lines.push(m.recording.file)
  }
  for (const section of book.sections) {
    lines.push(
      '',
      '———',
      [section.title, section.period].filter(Boolean).join(' · '),
      section.summary,
    )
    for (const m of section.items) {
      lines.push('', m.title, details(m), m.file)
      if (m.people.length) lines.push(m.people.join(', '))
      if (m.kind === 'photo') {
        if (m.caption) lines.push(m.caption)
        for (const q of unanswered(m))
          lines.push([q.about, q.prompt].filter(Boolean).join(' · '))
        m.messages.forEach(add)
      }
    }
  }
  if (book.messages.length) lines.push('', '———', 'Messages')
  book.messages.forEach(add)
  return lines.join('\r\n') + '\r\n'
}
