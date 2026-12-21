import { date, details, escape, unanswered } from './shared.js'

/** @typedef {import('./types.js').AlbumFile} AlbumFile */
/** @typedef {import('./types.js').Item} Item */
/** @typedef {import('./types.js').Message} Message */

/**
 * @param {string} file
 * @param {string} label
 */
function player(file, label, video = false) {
  const tag = video ? 'video' : 'audio'
  return `<${tag} controls preload="metadata" playsinline aria-label="${escape(label)}" src="${escape(file)}"></${tag}>
    <a class="original" href="${escape(file)}">Open ${video ? 'video' : 'recording'} file ↗</a>`
}
/** @param {Message} m */
function message(m) {
  return `<div class="note">
    <p class="by"><strong>${escape(m.narrator)}</strong> <time>${date(m.created_at)}</time></p>
    ${m.about ? `<small>About ${escape(m.about)}</small>` : ''}
    ${m.question ? `<p class="question">${escape(m.question)}</p>` : ''}
    ${m.body ? `<p dir="auto">${escape(m.body)}</p>` : ''}
    ${m.recording ? player(m.recording.file, 'Recording by ' + m.narrator) : ''}
  </div>`
}
/** @param {Item} m */
function memory(m) {
  const photograph = m.kind === 'photo'
  return `<article>
    <div>${
      photograph
        ? `<a class="print" href="${escape(m.file)}"><img loading="lazy" alt="${escape(m.title)}" src="${escape(m.file)}"></a>`
        : player(m.file, m.title, m.kind === 'video')
    }</div>
    <div>
      ${details(m) ? `<p class="when">${escape(details(m))}</p>` : ''}
      <h3>${escape(m.title)}</h3>
      ${m.people.length ? `<p class="names">${escape(m.people.join(' · '))}</p>` : ''}
      ${
        photograph
          ? `
        ${m.caption ? `<p dir="auto">${escape(m.caption)}</p>` : ''}
        ${unanswered(m)
          .map(
            (q) =>
              `<p class="question">${escape([q.about, q.prompt].filter(Boolean).join(' · '))}</p>`,
          )
          .join('')}
        ${m.messages.map(message).join('')}`
          : ''
      }
    </div>
  </article>`
}

/**
 * Static offline page for index.html. No JavaScript, no network requests.
 * @param {AlbumFile} book
 */
export function renderPage(book) {
  const links = book.sections.map(
    (s, i) => `<a href="#part-${i}">${escape(s.title)}</a>`,
  )
  if (book.messages.length) links.push('<a href="#messages">Messages</a>')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; media-src 'self' file:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escape(book.title)}</title>
<style>
*{box-sizing:border-box}
body{--blue:#154fa5;--rule:#d0deef;margin:0 auto;max-width:1080px;padding:0 clamp(16px,5vw,56px);color:#18273c;background:#fff;font:18px/1.55 "Avenir Next","Segoe UI","PingFang TC","Microsoft JhengHei",sans-serif;overflow-wrap:anywhere}
header{padding:clamp(36px,7vw,84px) 0 34px;border-top:6px solid var(--blue)}
h1,h2,h3,p{margin:0;white-space:pre-line}
h1,h2{font-family:Georgia,"Songti TC",serif;font-weight:400;letter-spacing:-.035em;line-height:1.1}
h1{font-size:clamp(40px,6.5vw,78px);color:var(--blue)}
header p{max-width:38em;font-size:clamp(19px,2vw,23px);margin-top:16px}
h2{font-size:clamp(30px,4vw,44px)}
h3{font-size:1.28em;line-height:1.28;letter-spacing:-.025em}
a,.by strong{color:var(--blue)}
a{text-underline-offset:4px}
a:hover{color:#0a326d}
a:focus-visible{outline:3px solid var(--blue);outline-offset:4px}
nav,footer,.by{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:6px 16px}
nav{justify-content:flex-start;border-block:1px solid var(--rule);padding:9px 0;gap:0 22px}
nav a,footer a{padding:9px 0;font-size:16px;font-weight:600}
section{padding:42px 0 16px}
section+section{border-top:2px solid var(--blue)}
.when,.names,time,small,.original,footer{color:#485f7b;font-size:15px}
.when{color:var(--blue);font-weight:600;margin-bottom:6px}
p+p,h2+p,h3+p{margin-top:10px}
article{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:clamp(18px,4vw,48px);padding:32px 0;align-items:start}
article+article,.note,.question{border-top:1px solid var(--rule)}
article>div{min-width:0}
.print{display:block;padding:7px;border:1px solid #d5dce3;box-shadow:0 3px 10px #16375814}
img,video,audio{display:block;width:100%;max-height:72vh;object-fit:contain}
audio{max-width:410px}
.note{margin-top:22px;padding-top:18px}
.note p:not(.by){white-space:pre-wrap}
.note audio{margin-top:12px}
.question{font-style:italic;color:#3d5676;padding-top:14px;margin-top:18px}
.note .question{border:none;padding:0}
.original{display:inline-block;padding:8px 0}
#messages{max-width:44em}
footer{margin-top:16px;padding:18px 0 36px;border-top:1px solid var(--rule)}
@media(max-width:680px){article{grid-template-columns:100%}section{padding-top:30px}body{font-size:17px}}
@media print{nav,footer,.original,audio,video{display:none}article,.note{break-inside:avoid}.print{box-shadow:none}}
</style>
</head>
<body id="top">
<header><h1>${escape(book.title)}</h1>${book.dedication ? `<p>${escape(book.dedication)}</p>` : ''}</header>
${links.length > 1 ? `<nav aria-label="In this album">${links.join('')}</nav>` : ''}
<main>
${book.sections
  .map(
    (s, i) => `<section id="part-${i}">
  ${s.period ? `<p class="when">${escape(s.period)}</p>` : ''}
  <h2>${escape(s.title)}</h2>
  ${s.summary ? `<p>${escape(s.summary)}</p>` : ''}
  ${s.items.map(memory).join('')}
</section>`,
  )
  .join('')}
${book.messages.length ? `<section id="messages"><h2>Messages</h2>${book.messages.map(message).join('')}</section>` : ''}
</main>
<footer>LifeStory · Private copy <a href="#top">Back to top ↑</a></footer>
</body>
</html>`
}
