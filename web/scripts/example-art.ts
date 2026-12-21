// Original illustrations. Portrait centers are the same coordinates used by the tree.
import sharp from 'sharp'
import { pages, people, type Page, type PersonID } from '../lib/ah-ling'
const ink = '#243347'
const clothes = [
  '#347a8a',
  '#365a8b',
  '#a44e3a',
  '#8661a3',
  '#b86b36',
  '#30515d',
  '#658d60',
  '#af4c5f',
]
const timeColors = ['#e9c998', '#b3cdb6', '#e19d86', '#b2cbd6', '#e4b97e']
const hairColors = [ink, '#392e30', '#352c24', '#273538']
const ellipse = (x: number, y: number, rx: number, ry: number, c: string) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`
const rect = (x: number, y: number, w: number, h: number, c: string, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}"/>`
const path = (d: string, fill: string, stroke = 'none', width = 3) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
function person(
  id: PersonID,
  x: number,
  y: number,
  z: number,
  year: number,
  angle: number,
  many: boolean,
) {
  const age = year - people[id].born
  const seed = Object.keys(people).indexOf(id)
  const small = age < 5
  const factor = ((small ? 0.72 : 1) * (many ? 0.86 : 1) * 3.3) / z
  const skin = ['#f1b486', '#eeaf7f', '#f8c195', '#f4bd8e'][seed % 4]
  const hair = age >= 62 ? '#78797b' : hairColors[seed % 4]
  const coat =
    id === 'ling'
      ? '#ce493f'
      : id === 'mum'
        ? '#448066'
        : clothes[seed % clothes.length]
  const long =
    [
      'ling',
      'mum',
      'kiu',
      'yan',
      'lai',
      'po',
      'sum',
      'ching',
      'suen',
      'lin',
      'lan',
    ].includes(id) && !small
  const glasses = ['dad', 'sing', 'man', 'yeh'].includes(id) && age > 23
  const face = [
    long ? rect(-102, -65, 204, 198, hair, 58) : '',
    path(
      'M-182 490L-165 205Q-162 120 -51 104L0 120L51 104Q163 120 165 205L182 490Z',
      coat,
    ),
    path('M-37 58L-37 121Q2 175 37 121L37 58Z', skin),
    path('M-37 74L-37 99Q0 130 37 99L37 67Z', '#cc855d'),
    path(
      'M-41 100L0 147L-48 178L-80 113Z M41 100L0 147L48 178L80 113Z',
      '#fff3d9',
    ),
    path(
      'M0 151V398M-108 194L-122 400 M108 194L122 400',
      'none',
      ink + '65',
      3,
    ),
    ...[184, 222, 260].map((h) => ellipse(11, h, 4, 4, '#fff3d9')),
    ellipse(0, -33, 95, 103, hair),
    ellipse(-83, 5, 17, 23, skin),
    ellipse(83, 5, 17, 23, skin),
    rect(-82, -105, 164, 202, skin, 78),
    small
      ? path(
          'M-84 -48Q-77 -137 15 -122Q80 -125 82 -62Q40 -100 25 -79Q-8 -64 -12 -95Q-58 -93 -84 -48Z',
          hair,
        )
      : long
        ? path(
            'M-93 40Q-122 -121 -19 -134Q95 -160 95 -17L82 15Q81 -43 34 -83Q-14 -43 -69 -50L-81 23Z',
            hair,
          )
        : path(
            'M-85 12L-92 -52Q-95 -110 -46 -121Q22 -153 88 -112L98 -71L79 12L66 -64Q22 -33 -59 -62L-75 -14Z',
            hair,
          ),
    ...[-1, 1].flatMap((s) => [
      path(`M${s * 34 - 14} -24q14 -9 28 0`, 'none', hair, 5),
      ellipse(49 * s, 23, 16, 8, '#e89577'),
      age > 12 && seed % 3 === 1
        ? path(`M${s * 34 - 9} 3q10 -12 18 0`, 'none', ink, 5)
        : ellipse(34 * s, -1, 5, 7, ink),
      glasses
        ? path(
            `M${s * 34 - 28} -14h56v13q0 24 -28 24q-28 0 -28 -24Z`,
            'none',
            ink,
            4,
          )
        : '',
    ]),
    glasses ? path('M-6 -6H6', 'none', ink, 4) : '',
    path('M-1 4L-6 23L4 25', 'none', '#b36a50', 3),
    path('M-25 42Q0 51 25 42Q3 84 -25 42Z', '#863b34'),
    path('M-18 46Q0 50 18 46Q0 59 -18 46Z', '#fff4e2'),
  ].join('')
  return `<g transform="translate(${x * 1232} ${y * 928}) scale(${factor}) rotate(${angle})">${face}</g>`
}
function clock(x: number, y: number, r: number, fast: boolean) {
  return `<g transform="translate(${x} ${y}) scale(${r / 100})">${ellipse(0, 0, 104, 104, ink)}${ellipse(0, 0, 91, 91, '#fff3d8')}${Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${30 * i})" d="M0 -72V-84" stroke="${ink}" stroke-width="5"/>`).join('')}${path(fast ? 'M-50 25L0 0 45.3 -50.5' : 'M-48 28L0 0V-68', 'none', ink, 7)}${ellipse(0, 0, 7, 7, '#d74d35')}</g>`
}
function cassette() {
  return `<g transform="translate(465 704) rotate(-2)">${rect(0, 0, 290, 158, ink, 14)}${rect(12, 12, 266, 108, '#fbe9c4', 9)}${rect(12, 31, 266, 11, '#d66242')}${rect(42, 52, 207, 60, '#564743', 30)}${rect(117, 66, 58, 30, '#a2b6b4', 4)}${[78, 211].map((x) => ellipse(x, 81, 20, 20, '#fff1d3') + ellipse(x, 81, 11, 11, ink)).join('')}${path('M51 157L66 131H224L239 157Z', '#536173')}</g>`
}
export async function illustrate(p: Page, index: number) {
  const scene = [
    rect(0, 0, 1232, 928, timeColors[index % 5]),
    rect(0, 0, 1232, 58, '#745442'),
    rect(0, 55, 1232, 14, '#c38558'),
  ]
  const front = [
    'tape',
    'toronto',
    'window',
    'teens',
    'shop',
    'reunion',
    'travel',
  ].includes(p.id)
  for (const left of [30, 435, 840]) {
    scene.push(
      rect(left, 100, 364, 492, '#825743'),
      rect(left + 14, 114, 336, 458, '#c8e0e2'),
    )
    for (let i = 0; i < 5; i++) {
      const top = 166 + (((i + 1) * (index + 3) * 43 + left) % 190),
        x = left + 15 + i * 67
      scene.push(
        rect(
          x,
          top,
          66,
          570 - top,
          ['#789aa4', '#a8b0ac', '#c7997a'][(left + i + index) % 3],
        ),
      )
      for (let j = 0; j < 4; j++)
        scene.push(
          rect(x + 10, top + 15 + j * 42, 22, 26, '#f8dca8'),
          rect(x + 40, top + 15 + j * 42, 14, 26, ink),
        )
    }
    scene.push(
      rect(left + 172, 112, 14, 463, '#976647'),
      rect(left, 249, 360, 9, '#996648'),
    )
  }
  if (p.id === 'shop' || p.id === 'return' || p.id === 'tape') {
    scene.push(
      rect(0, 0, 1232, 572, '#9d6343'),
      rect(4, 22, 1228, 21, '#674334'),
      rect(0, 302, 1232, 17, '#714832'),
    )
    for (let i = 0; i < 5; i++)
      scene.push(clock(122 + i * 247, 165, 84 + (i % 2) * 15, i === 2))
    for (let i = 0; i < 9; i++)
      scene.push(
        rect(24 + 133 * i, 336, 119, 209, '#ddae75'),
        rect(60 + 133 * i, 363, 48, 11, ink, 5),
      )
  }
  scene.push(rect(0, 569, 1232, 38, '#956041'))
  const crowd = p.tags.length > 4
  const sorted = [...p.tags].sort((a, b) => a[2] - b[2])
  for (const [id, x, y, z] of sorted)
    scene.push(
      person(
        id,
        x,
        y,
        z,
        p.year,
        (x > 0.5 ? -1 : 1) * (3 + (index % 6)),
        crowd,
      ),
    )
  scene.push(
    rect(0, 682, 1232, 246, '#976248'),
    rect(0, 694, 1232, 196, '#bf8055'),
  )
  for (let i = 0; i < 7; i++)
    scene.push(rect(0, 706 + i * 26, 1232, 2, '#b97851'))
  if (front) scene.push(cassette())
  for (const x of front ? [210, 1005] : [238, 493, 737, 990]) {
    scene.push(
      ellipse(x, 810, 94, 26, '#87553f'),
      ellipse(x, 795, 96, 24, '#f4eee2'),
      path(`M${x - 55} 738q5 66 55 66t55 -66Z`, '#eee2c9'),
      ellipse(x, 738, 55, 14, '#faf1d4'),
      ellipse(x, 739, 42, 9, '#aa6240'),
      path(`M${x - 44} 772q44 12 88 0`, 'none', '#335da2', 7),
    )
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1232" height="928">${scene.join('')}</svg>`
  const pix = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer()
  let rand = index + 181
  for (let y = 0; y < 928; y++)
    for (let x = 0; x < 1232; x++) {
      rand = (Math.imul(rand, 1664525) + 1013904223) >>> 0
      const a =
        ((rand >>> 24) - 128) * 0.095 -
        8 * (Math.pow((x - 616) / 616, 4) + Math.pow((y - 464) / 464, 4))
      const idx = (y * 1232 + x) * 3
      for (let c = 0; c < 3; c++)
        pix[idx + c] = Math.max(0, Math.min(255, pix[idx + c] + a))
    }
  let image = sharp(pix, { raw: { width: 1232, height: 928, channels: 3 } })
  if (p.year <= 1951 || p.id === 'parents')
    image = image.grayscale().tint('#b0a292')
  await image.webp({ quality: 91 }).toFile('public/ah-ling/' + p.id + '.webp')
}
export async function artwork() {
  for (const [i, p] of pages.entries()) await illustrate(p, i)
  await sharp('public/ah-ling/tea.webp')
    .resize(1024)
    .webp()
    .toFile('public/supper.webp')
}
