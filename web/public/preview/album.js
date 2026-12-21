import { album } from './memories.js'

const get = (s) => document.querySelector(s)
const player = get('audio')
const trace = get('#sound')
let page = document.body.className === 'Family' ? 6 : 11,
  zh = false
const say = (a, b) => (zh ? b : a)
document
  .querySelectorAll('img[data-photo]')
  .forEach((img) => (img.src = album[Number(img.dataset.photo)].src))
function status() {
  get('.play').textContent = player.paused ? '▶' : 'Ⅱ'
  get('#action').textContent = player.paused
    ? say('Listen', '聽錄音')
    : say('Pause', '暫停')
  const left = Math.max(
    0,
    Math.round(album[page].len - (player.ended ? 0 : player.currentTime)),
  )
  if (trace) {
    const progress = player.ended
      ? 0
      : player.currentTime / (player.duration || album[page].len)
    trace.ownerSVGElement.style.setProperty(
      '--played',
      Math.min(100, progress * 100) + '%',
    )
  }
  get('#time').textContent = '0:' + String(left).padStart(2, '0')
}
function render() {
  const p = album[page]
  const k = zh ? 1 : 0
  document.documentElement.lang = say('en', 'zh-Hant')
  get('#language').textContent = say('繁體中文', 'English')
  get('#language').lang = say('zh-Hant', 'en')
  document
    .querySelectorAll('[data-en]')
    .forEach((e) => (e.textContent = zh ? e.dataset.zh : e.dataset.en))
  get('#number').textContent = say(
    'Photo ' + (page + 1) + ' of 15',
    '第 ' + (page + 1) + ' 張，共 15 張',
  )
  get('#title').textContent = p.title[k]
  get('.date').textContent = say(
    p.town[k] + ', ' + p.year,
    p.year + ' 年，' + p.town[k],
  )
  get('.words').textContent = say('“' + p.en + '”', '「' + p.zh + '」')
  get('.photo').alt = say(p.alt, p.altZh)
  document
    .querySelectorAll('[data-go]')
    .forEach((b) =>
      b.setAttribute('aria-current', String(Number(b.dataset.go) === page)),
    )
  status()
}
function openAt(i, first = false) {
  player.pause()
  page = (i + album.length) % album.length
  const p = album[page]
  player.src = p.sound
  if (trace) {
    // The 36 samples per recording represent the volume in equal time intervals.
    const bars = [...p.wave].map((sample, i) => {
      const h = parseInt(sample, 16) * 0.875
      return 'M' + (4 * i + 2) + ' ' + (16 - h) + 'v' + 2 * h
    })
    trace.setAttribute('d', bars.join(' '))
  }
  get('[role=status]').textContent = ''
  if (get('.photo').getAttribute('src') !== p.src) get('.photo').src = p.src
  render()
  if (!first && get('section').getBoundingClientRect().top < 0)
    get('section').scrollIntoView({ block: 'start' })
}
get('#next').onclick = () => openAt(page + 1)
get('#prev').onclick = () => openAt(page - 1)
get('#listen').onclick = async () => {
  if (!player.paused) return player.pause()
  try {
    await player.play()
  } catch (e) {
    if (e.name !== 'AbortError')
      get('[role=status]').textContent = say(
        'Couldn’t play the voice note. The words are below.',
        '暫時播唔到錄音。可以睇下面嘅文字。',
      )
  }
}
get('#language').onclick = () => {
  zh = !zh
  render()
}
document
  .querySelectorAll('[data-go]')
  .forEach((b) => (b.onclick = () => openAt(Number(b.dataset.go))))
player.onplay = player.onpause = player.ontimeupdate = player.onended = status
openAt(page, true)
