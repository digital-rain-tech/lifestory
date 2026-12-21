import { album, family } from './memories.js'
import { shareStory, storyUrl, isLocalAddress } from './share.js'

const localOnly = isLocalAddress(location.href)

const get = (selector) => document.querySelector(selector)
const reader = get('#reader')
const audio = get('article audio')
const image = get('#picture img')
const query = new URLSearchParams(location.search)
export let current =
  album.find((p) => p.id === query.get('memory')) ??
  album.find((p) => p.id === 'shop')
let person = ''
let language = query.get('lang') === 'zh' ? 1 : 0
const say = (en, zh) => (language ? zh : en)
const sequence = () =>
  album
    .filter((p) => !person || person in p.faces)
    .sort((a, b) => a.year - b.year)

function playLabel() {
  const playing = !audio.paused
  const label = playing ? say('Pause', '暫停') : say('Play', '播放')
  get('#play-label').textContent = label
  get('#picture').setAttribute('aria-label', label)
  get('#play').classList.toggle('playing', playing)
  get('.tour-signup').hidden = !audio.ended || current !== sequence().at(-1)
}

function portrait(id) {
  const who = family[id]
  const button = document.createElement('button')
  const face = document.createElement('span')
  face.className = 'face'
  const coords = current.faces[id]
  if (coords) {
    const [x, y, zoom] = coords
    const crop = document.createElement('img')
    const offset = (pos, scale) =>
      Math.min(0, Math.max(1 - scale, 0.5 - scale * pos)) * 100 + '%'
    crop.src = current.src
    crop.alt = ''
    crop.style.width = zoom * 100 + '%'
    crop.style.left = offset(x, zoom)
    crop.style.top = offset(y, (zoom * 928) / 1232)
    face.append(crop)
  } else {
    // A newly added name has no portrait coordinates in this preview.
    face.textContent = who.name[language][0]
    face.setAttribute('aria-hidden', 'true')
  }
  const name = document.createElement('span')
  name.textContent = who.name[language]
  const age = current.year - who.born
  const years = document.createElement('small')
  years.textContent =
    age < 0
      ? ''
      : age === 0
        ? say('Baby', '出世嗰年')
        : say('Age ' + age, age + ' 歲')
  name.append(years)
  button.append(face, name)
  button.setAttribute('aria-pressed', String(person === id))
  button.addEventListener('click', () => follow(person === id ? '' : id))
  return button
}

function describe() {
  const photos = sequence()
  const title = person
    ? family[person].name[language]
    : say('Ah Ling’s family', '阿玲一家')
  document.documentElement.lang = say('en', 'zh-Hant')
  reader.querySelector('h1').textContent = title
  document.title = title + ' · LifeStory'
  reader
    .querySelectorAll('[data-en]')
    .forEach((el) => (el.textContent = say(el.dataset.en, el.dataset.zh)))
  get('#lang').textContent = say('繁體中文', 'English')
  if (localOnly) {
    get('#share').textContent = say('Copy local link', '複製本機連結')
    get('#local-only').hidden = false
    get('#local-only').textContent = say(
      'This link works only on this computer.',
      '此連結只適用於這部電腦。',
    )
  }
  get('#lang').lang = say('zh-Hant', 'en')
  const place = current.town[language]
  get('#where').textContent = say(
    place + ' · ' + current.year,
    current.year + ' 年 · ' + place,
  )
  get('#count').textContent =
    photos.indexOf(current) + 1 + say(' of ', ' / ') + photos.length
  get('#memory').textContent = current.title[language]
  get('#note').textContent = say(
    '“' + current.en + '”',
    '「' + current.zh + '」',
  )
  image.alt = say(current.alt, current.altZh)
  get('#people').replaceChildren(...Object.keys(current.faces).map(portrait))
  get('.people-line').hidden = get('#people').hidden = !Object.keys(
    current.faces,
  ).length
  get('#all').hidden = !person
  get('#start').hidden = photos.length === 1
  get('#previous').disabled = get('#forward').disabled = photos.length === 1
  get('#share-status').textContent = ''
  get('#copy-link').hidden = true
  playLabel()
}

function openPhoto(photo, play = false) {
  audio.pause()
  current = photo
  if (image.getAttribute('src') !== photo.src) image.src = photo.src
  audio.src = photo.sound
  get('#problem').textContent = ''
  describe()
  if (play) listen()
}

function focusReader() {
  reader.querySelector('h1').focus({ preventScroll: true })
  window.scrollTo(0, 0)
}

function follow(id) {
  person = id
  if (person) openPhoto(sequence()[0])
  else describe()
  focusReader()
}

function advance(by, automatic = false) {
  const photos = sequence()
  const next = photos.indexOf(current) + by
  if (automatic && next === photos.length) return playLabel()
  openPhoto(
    photos[(next + photos.length) % photos.length],
    automatic || !audio.paused,
  )
}

async function listen() {
  get('#problem').textContent = ''
  try {
    await audio.play()
  } catch (err) {
    if (err.name !== 'AbortError')
      get('#problem').textContent = say(
        'Tap Play to try again. You can also read the note below.',
        '請再撳播放，或者睇下面嘅文字。',
      )
  }
}

get('#previous').onclick = () => advance(-1)
get('#forward').onclick = () => advance(1)
get('#play').onclick = get('#picture').onclick = () =>
  audio.paused ? listen() : audio.pause()
get('#lang').onclick = () => {
  language = 1 - language
  describe()
}
get('#start').onclick = () => {
  openPhoto(sequence()[0], true)
  focusReader()
}
get('#all').onclick = () => follow('')
audio.onplay = audio.onpause = playLabel
audio.onended = () => advance(1, true)

get('#share').onclick = async () => {
  const url = storyUrl(current.id, Boolean(language))
  const result = await shareStory(
    url,
    say('This made me think of our family.', '見到呢張相，我諗起我哋一家。'),
  )
  const manual = result === 'manual'
  get('#share-status').textContent =
    result === 'copied'
      ? localOnly
        ? say('Local link copied.', '已複製本機連結。')
        : say('Photo link copied.', '已複製連結。')
      : manual
        ? localOnly
          ? say('Copy this local link.', '複製本機連結。')
          : say('Copy this link to share the photo.', '複製連結分享呢張相。')
        : ''
  const input = get('#copy-link')
  input.hidden = !manual
  if (manual) {
    input.value = url
    input.focus()
    input.select()
  }
}

export function showReader(photo) {
  reader.hidden = false
  person = ''
  language = 0
  openPhoto(photo)
  focusReader()
}
export function hideReader() {
  audio.pause()
  reader.hidden = true
}
if (!reader.hidden) openPhoto(current)
