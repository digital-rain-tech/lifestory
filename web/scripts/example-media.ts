// Offline generator. The illustrated samples are shipped ready to play.
// No production assets, uploaded photos, real voices or hosted synthesizers are inputs.
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { pages, sounds } from '../lib/ah-ling'
import { notes, meiNote } from '../lib/voice-notes'
import { artwork } from './example-art'

const scratch = mkdtempSync(join(tmpdir(), 'ls-examples-'))
const out = 'public/ah-ling/'
const voices = 'public/preview/voice/'
const rate = 22050
const bytes = (sec: number) => Math.round(sec * rate) * 2
const ff = (args: string[], input?: Buffer) =>
  execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', ...args], {
    input,
    maxBuffer: 32 * 1024 * 1024,
  })
const pcm = ['-f', 's16le', '-ar', String(rate), '-ac', '1']
function mp3(file: string, contents: Buffer) {
  ff(
    [
      ...pcm,
      '-i',
      'pipe:0',
      '-map_metadata',
      '-1',
      '-codec:a',
      'libmp3lame',
      '-b:a',
      '64k',
      file,
    ],
    contents,
  )
}
function sound(which: 'clock' | 'rain' | 'till') {
  const b = Buffer.alloc(bytes(5))
  let seed = 4401
  for (let i = 0; i < b.length / 2; i++) {
    const t = i / rate
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const noise = (seed / 2 ** 32) * 2 - 1
    const wave = (hz: number) => Math.sin(2 * Math.PI * hz * t)
    const x =
      which === 'clock'
        ? (noise + wave(Math.floor(t * 2) % 2 === 0 ? 1710 : 1460)) *
          Math.exp(-(t % 0.5) * 110) *
          0.33
        : which === 'rain'
          ? noise * (0.09 + 0.03 * wave(0.34))
          : t < 0.32
            ? (noise + wave(240)) * Math.exp(-t * 18) * 0.43
            : (wave(1970) + wave(910)) * Math.exp(-(t - 0.32) * 2.7) * 0.25
    b.writeInt16LE(Math.round(x * 30000), i * 2)
  }
  mp3(out + which + '.mp3', b)
}
const greeting = '阿玲，早晨呀。係老豆呀。'
const script = [
  {
    voice: 'f3',
    text: '阿欣呀，你睇吓呢張相吖。嗱，著紅衫嗰個係我嚟㗎。你睇吓你公公笑到……見唔見到上面嗰個鐘呀？我偷偷哋較快咗七分鐘。我嗰陣真係以為佢唔知㗎。',
  },
  { voice: 'm2', text: sounds.lau.zh },
  { voice: 'f3', text: '佢話，婆婆，播多次吖。我想聽多次佢叫你個名。' },
  { voice: 'm2', text: greeting },
  { voice: 'f3', text: sounds.ling.zh },
  ...pages.map((p) => ({ voice: 'f3', text: notes[p.id].text })),
  { voice: 'f4', text: meiNote.text },
]
function speech(i: number, duration: number) {
  const file = join(scratch, i + '.wav')
  const seconds = (readFileSync(file).length - 44) / (rate * 2)
  const speed = Math.max(0.78, seconds / (duration - 0.12))
  const samples = ff([
    '-i',
    file,
    '-af',
    'atempo=' + speed + ',volume=0.84',
    ...pcm,
    'pipe:1',
  ])
  const result = Buffer.alloc(bytes(duration))
  samples.copy(result)
  return result
}
async function film(vert: boolean, audio: Buffer) {
  const w = vert ? 540 : 960,
    h = vert ? 960 : 540
  const scenes = [
    [
      'shop',
      'Ah Ling  /  1984',
      'I set the clock seven minutes fast.',
      'I really thought he didn’t know.',
      14,
    ],
    [
      'tape',
      'Dad’s cassette',
      'I haven’t fixed it. I’ll let you do it',
      'when you come home.',
      12,
    ],
    [
      'window',
      'Forty years later',
      'Play it again, Grandma.',
      'I want to hear him say your name.',
      9,
    ],
    ['shop', 'Dad’s cassette', 'Morning, Ah Ling.', 'It’s Dad.', 6.5],
  ] as const
  const list: string[] = []
  for (const [name, who, first, second, seconds] of scenes) {
    const idx = list.length
    const src = await sharp(out + name + '.webp')
      .resize(w, vert ? 510 : 388, {
        fit: vert ? 'contain' : 'cover',
        position: 'centre',
        background: '#11263a',
      })
      .png()
      .toBuffer()
    const top = vert ? 110 : 0
    const baseline = vert ? 680 : 426
    const labels = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g font-family="sans-serif" text-anchor="middle" fill="white"><text x="50%" y="${baseline}" font-weight="bold" font-size="20" fill="#abcfff">${who}</text><text x="50%" y="${baseline + 40}" font-size="${vert ? 24 : 28}">${first}</text><text x="50%" y="${baseline + 76}" font-size="${vert ? 24 : 28}">${second}</text></g></svg>`,
    )
    await sharp({
      create: { width: w, height: h, channels: 3, background: '#11263a' },
    })
      .composite([{ input: src, left: 0, top }, { input: labels }])
      .png()
      .toFile(join(scratch, idx + '.png'))
    list.push(
      "file '" + idx + ".png'\noption framerate 24\nduration " + seconds,
    )
  }
  writeFileSync(
    join(scratch, 'list.txt'),
    list.join('\n') + "\nfile '3.png'\noption framerate 24\n",
  )
  ff(
    [
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      join(scratch, 'list.txt'),
      ...pcm,
      '-i',
      'pipe:0',
      '-t',
      '41.5',
      '-vf',
      'fps=24,format=yuv420p',
      '-c:v',
      'libx264',
      '-threads',
      '2',
      '-preset',
      'veryfast',
      '-tune',
      'stillimage',
      '-c:a',
      'aac',
      '-b:a',
      '64k',
      '-movflags',
      '+faststart',
      out + (vert ? 'portrait.mp4' : 'film.mp4'),
    ],
    audio,
  )
}
async function examples() {
  mkdirSync(out, { recursive: true })
  mkdirSync(voices, { recursive: true })
  await artwork()
  execFileSync(
    process.env.PYTHON || 'python3',
    ['scripts/speech.py', scratch],
    { input: JSON.stringify(script) },
  )
  const guide = Buffer.alloc(bytes(notes.window.end))
  for (const [i, p] of pages.entries()) {
    const { at, end, quote } = notes[p.id]
    const part = Buffer.alloc(bytes(end) - bytes(at))
    speech(i + 5, (quote ?? end) - at).copy(part)
    if (quote)
      speech(
        p.id === 'tape' ? 1 : p.id === 'toronto' ? 4 : 3,
        end - quote,
      ).copy(part, bytes(quote - at))
    part.copy(guide, bytes(at))
    mp3(voices + p.id + '.mp3', part)
  }
  mp3(out + 'notes.mp3', guide)
  mp3(out + 'lau.mp3', speech(1, 10.4))
  mp3(out + 'ling.mp3', speech(4, 4.6))
  mp3(out + 'mei.mp3', speech(script.length - 1, 11.6))
  sound('clock')
  sound('rain')
  sound('till')
  const audio = Buffer.concat([14, 12, 9, 6.5].map((s, i) => speech(i, s)))
  await film(false, audio)
  await film(true, audio)
  ff([
    '-i',
    out + 'film.mp4',
    '-t',
    '6',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-movflags',
    '+faststart',
    out + 'watchmaker.mp4',
  ])
  ff([
    '-i',
    out + 'film.mp4',
    '-c',
    'copy',
    '-movflags',
    '+faststart',
    out + 'LifeStory.mp4',
  ])
}
examples()
  .finally(() => rmSync(scratch, { recursive: true, force: true }))
  .catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
