// Generate a small, selectable two-page PDF using standard PDF fonts.
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
const folder = fileURLToPath(new URL('../guides/', import.meta.url))
const pages = [
  [
    'FOR EVERYONE',
    'Leave a memory',
    [
      [
        '1   Open your invitation',
        [
          'Use your own link within seven days.',
          'Accept it and save your sign-in code.',
          'Use that code to come back later.',
        ],
      ],
      [
        '2   Choose a moment',
        [
          'Pick a role or open All years. Add a',
          'photo or write a message. A voice note',
          'can tell the story in your own words.',
        ],
      ],
      [
        '3   Tell a short story',
        [
          'Try "On my first day you..." or',
          '"I still remember when we..."',
          'Save it to share with the whole album.',
        ],
      ],
      [
        '4   Changed your mind?',
        [
          'Edit or delete your own contributions.',
          'Ask an organizer for help. A viewer can',
          'read and listen but cannot post.',
        ],
      ],
    ],
    'Keep invitations and sign-in codes private.',
  ],
  [
    'FOR ORGANIZERS',
    'Set up a farewell',
    [
      [
        '1   Make it personal',
        [
          'Use album settings to change the title',
          'and dedication. Open Organize farewell',
          'to group memories by role or year.',
        ],
      ],
      [
        '2   Invite each person',
        [
          'Choose Invite someone. Give coworkers',
          'Contributor access. A Viewer can read',
          'everything. An Organizer can manage it.',
        ],
      ],
      [
        '3   Check the album',
        [
          'Look through All years. Organizers can',
          'edit or delete any contribution. Replies',
          'stay when a photo is removed.',
        ],
      ],
      [
        '4   Give them a copy',
        [
          'In Farewell, choose Download album,',
          'then Download ZIP. Unzip on a computer',
          'and open index.html to play it offline.',
        ],
      ],
    ],
    'Anyone with the ZIP can open it. Share privately.',
  ],
]
function draw([audience, title, steps, foot], page) {
  let stream = '0.92 0.96 1 rg 0 478 342 96 re f\n'
  const label = (x, y, size, txt, bold = false, blue = false) => {
    if (!/^[ -~]+$/.test(txt)) throw Error('Use PDF base-font characters.')
    stream += `BT /${bold ? 'B' : 'R'} ${size} Tf ${blue ? '0.08 0.29 0.59' : '0.09 0.15 0.24'} rg 1 0 0 1 ${x} ${y} Tm (${txt.replace(/[\\()]/g, '\\$&')}) Tj ET\n`
  }
  label(21, 543, 11, 'LifeStory    /    ' + audience, true, true)
  label(286, 543, 10, page + ' / 2')
  label(21, 501, 25, title, true)
  for (const [i, [head, body]] of steps.entries()) {
    const y = 445 - i * 101
    label(21, y, 16, head, true, true)
    body.forEach((line, j) => label(21, y - 23 - 18 * j, 14, line))
  }
  label(21, 29, 12, foot, true, true)
  return `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`
}
const objects = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [5 0 R 7 0 R] /Count 2 >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ...pages.flatMap((page, index) => [
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 342 574] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${6 + index * 2} 0 R >>`,
    draw(page, index + 1),
  ]),
]
let file = '%PDF-1.4\n'
const offsets = objects.map((body, index) => {
  const at = Buffer.byteLength(file)
  file += `${index + 1} 0 obj\n${body}\nendobj\n`
  return at
})
const at = Buffer.byteLength(file)
file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
for (const n of offsets) file += String(n).padStart(10, '0') + ' 00000 n \n'
file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`
mkdirSync(folder, { recursive: true })
writeFileSync(join(folder, 'Workplace-farewell.pdf'), file)
