import { album, family } from './memories.js'
import { makeReview } from './face-review.js'
const { indexFaces, fresh, cover, choosePortrait, correct, placeFace } =
  makeReview(album, family)

const $ = (s) => document.querySelector(s)
const storageKey = 'lifestory:fictional-face-check:v1'
const large = matchMedia('(min-width: 780px)')
let history = [fresh()]
try {
  const saved = JSON.parse(sessionStorage.getItem(storageKey))
  if (
    Array.isArray(saved) &&
    saved.length &&
    saved.every((s) =>
      indexFaces(s).every(
        (f) => f.photo && (!f.person || Object.hasOwn(family, f.person)),
      ),
    )
  )
    history = saved
} catch {
  /* In private browsing the demo can still run in memory. */
}
let state = history.at(-1),
  faces = indexFaces(state)
const query = new URLSearchParams(location.search)
let left = Object.hasOwn(family, query.get('person'))
  ? query.get('person')
  : 'mum'
let right = left === 'ling' ? 'mum' : 'ling'
let mode = ['circle', 'grid'].includes(query.get('view'))
  ? query.get('view')
  : 'compare'
let zh = query.get('lang') === 'zh',
  notice = ''
const picked = new Set()
const say = (en, cn) => (zh ? cn : en)
const name = (id) => family[id]?.name[Number(zh)] || say('Unnamed', '未有名')
const group = (id) => faces.filter((f) => f.person === id)
const idFace = (id) => faces.find((f) => f.id === id)
const feature = (id) => cover(state, id, faces)
const E = (tag, cls = '', label = '') => {
  const el = document.createElement(tag)
  el.className = cls
  if (label) el.textContent = label
  return el
}
function button(label, fn, cls = '') {
  const el = E('button', cls, label)
  el.type = 'button'
  el.onclick = fn
  return el
}
function selectPerson(value, label, change, skip, extra = '') {
  const sel = E('select')
  sel.setAttribute('aria-label', label)
  if (extra) sel.add(new Option(extra, ''))
  for (const id of Object.keys(family)) {
    if (id === skip) continue
    sel.add(new Option(name(id), id))
  }
  sel.value = value
  sel.onchange = () => change(sel.value)
  return sel
}
function picture(p) {
  const i = E('img')
  i.src = p.src
  i.alt = ''
  i.draggable = false
  return i
}
function crop(f) {
  const el = E('span', 'crop')
  if (!f?.crop) {
    el.textContent = f?.person ? name(f.person)[0] : '?'
    return el
  }
  const [x, y, z] = f.crop
  const img = picture(f.photo)
  const shift = (pos, scale) =>
    Math.min(0, Math.max(1 - scale, 0.5 - pos * scale)) * 100 + '%'
  Object.assign(img.style, {
    width: z * 100 + '%',
    left: shift(x, z),
    top: shift(y, (z * 928) / 1232),
  })
  el.append(img)
  return el
}
const title = (f) => f.photo.title[Number(zh)] + ' · ' + f.photo.year
const selected = () => [...picked].map(idFace)
function save(next, message) {
  if (next) history = [...history.slice(-19), next]
  else history.pop()
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(history))
  } catch {
    message += say(' Edits only last until reload.', ' 重載後會還原。')
  }
  state = history.at(-1)
  faces = indexFaces(state)
  notice = message
  picked.clear()
  $('#options').close()
  render()
  window.scrollTo(0, 0)
}
function showOriginal(f) {
  $('#context-title').textContent = title(f)
  $('#context').replaceChildren(marked(f.photo, f.crop))
  const image = $('#context img')
  image.alt = zh ? f.photo.title[1] : f.photo.alt
  $('#original').showModal()
}
function marked(photo, coords) {
  const frame = E('span', 'print')
  frame.append(picture(photo))
  if (coords) {
    const [x, y, z] = coords
    const pin = E('span', 'target')
    Object.assign(pin.style, {
      left: x * 100 + '%',
      top: y * 100 + '%',
      width: 100 / z + '%',
    })
    frame.append(pin)
  }
  return frame
}
function dialog(heading, ...items) {
  const h = E('h2', '', heading)
  h.id = 'option-title'
  h.tabIndex = -1
  h.autofocus = true
  const el = $('#panel')
  el.replaceChildren(
    h,
    ...items,
    button(say('Cancel', '取消'), () => $('#options').close(), 'cancel'),
  )
  if (!$('#options').open) $('#options').showModal()
  h.focus({ preventScroll: true })
  $('#options').scrollTop = 0
}
function portraitSettings(person) {
  const f = feature(person)
  const items = []
  if (f) {
    items.push(
      crop(f),
      button(
        say('That’s not ' + name(person), '呢個唔係' + name(person)),
        () => {
          picked.clear()
          picked.add(f.id)
          refreshPicked()
          review(null)
        },
        'primary',
      ),
    )
  }
  if (f)
    items.push(
      button(say('Choose a different portrait', '揀另一張頭像'), () =>
        portraitPicker(person),
      ),
    )
  if (f)
    items.push(button(say('See full photo', '睇原相'), () => showOriginal(f)))
  items.push(
    button(say('Add a missing face', '補加人像'), () => addPhoto(person)),
  )
  dialog(say(name(person) + '’s portrait', name(person) + '嘅頭像'), ...items)
}
function portraitPicker(person) {
  const grid = E('div', 'mini-grid')
  for (const f of group(person).filter((f) => f.crop)) {
    const b = button('', () =>
      save(
        choosePortrait(state, person, f.id),
        say('Portrait updated. All tags kept.', '已換頭像，所有標記不變。'),
      ),
    )
    b.append(crop(f), E('span', '', String(f.photo.year)))
    b.setAttribute('aria-label', title(f))
    b.setAttribute('aria-current', String(feature(person)?.id === f.id))
    grid.append(b)
  }
  dialog(
    say(
      'Choose a portrait for ' + name(person),
      '幫' + name(person) + '揀頭像',
    ),
    E('p', '', say('This only changes the portrait.', '只會更改頭像。')),
    grid,
  )
}
function review(destination = '') {
  const list = selected()
  if (!list.length) return
  const rows = E('div', 'review-list')
  const moves = []
  const summary = E('div', 'summary')
  const apply = button(say('Apply changes', '確認更改'), () => {}, 'primary')
  const hold = destination === 'hold'
  function preview() {
    const changes = moves.filter(
      (move) => hold || move.to !== move.from || state.unsure[move.id],
    )
    apply.disabled = !changes.length
    if (!changes.length) {
      summary.replaceChildren(
        E(
          'p',
          'muted',
          say('Choose a name to make a change.', '揀個名先可以更改。'),
        ),
      )
      return
    }
    const next = correct(state, changes, hold ? [left, right] : null)
    const after = indexFaces(next)
    summary.replaceChildren()
    const affected = new Set(
      changes.flatMap((m) => [m.from, m.to]).filter(Boolean),
    )
    for (const id of affected) {
      const before = feature(id),
        replacement = cover(next, id, after)
      const counts =
        group(id).length + ' → ' + after.filter((f) => f.person === id).length
      const line = E('p', 'impact')
      line.append(E('strong', '', name(id)), E('span', '', counts))
      if (before?.id !== replacement?.id) {
        line.append(crop(before), E('span', '', '→'), crop(replacement))
        line.setAttribute(
          'aria-label',
          name(id) + ' ' + counts + say(' · portrait changes', ' · 換頭像'),
        )
      }
      summary.append(line)
    }
    const number = changes.length
    summary.append(
      E(
        'p',
        'muted',
        say(
          'Only ' +
            number +
            (number === 1 ? ' tag changes.' : ' tags change.') +
            ' All photos and recordings stay.',
          '只會改 ' + number + ' 個標記。相片同錄音全部保留。',
        ),
      ),
    )
    apply.onclick = () =>
      save(
        next,
        hold
          ? say('Set aside for review.', '已留待確認。')
          : say(
              number === 1 ? 'One face updated.' : number + ' faces updated.',
              '已更改 ' + number + ' 個人像。',
            ),
      )
  }
  for (const f of list) {
    const move = {
      id: f.id,
      from: f.person,
      to: hold ? null : destination || null,
    }
    moves.push(move)
    const row = E('div', 'match-row')
    const full = button('', () => showOriginal(f), 'source-photo')
    full.setAttribute(
      'aria-label',
      say('See full photo', '睇原相') + ' ' + title(f),
    )
    full.append(crop(f))
    const fields = E('div', 'match-fields')
    fields.append(button(title(f), () => showOriginal(f)))
    if (hold)
      fields.append(E('p', '', say('Keep between both people', '留喺兩人之間')))
    else {
      const sel = selectPerson(
        move.to || '',
        say('Assign face', '選擇人物') + ' ' + title(f),
        (id) => {
          move.to = id || null
          preview()
        },
        f.person,
        say('Leave unnamed', '暫不命名'),
      )
      fields.append(sel)
    }
    row.append(full, fields)
    rows.append(row)
  }
  const origin = list[0].person
  const main = hold
    ? say('Leave these open?', '留待確認？')
    : origin
      ? say('Remove from ' + name(origin) + '?', '從' + name(origin) + '移除？')
      : say('Who is this?', '呢個係邊個？')
  preview()
  dialog(main, rows, summary, apply)
}
function addPhoto(person) {
  const grid = E('div', 'mini-grid library')
  for (const photo of album) {
    const b = button('', () => markPhoto(photo, person))
    b.setAttribute('aria-label', photo.title[Number(zh)] + ' · ' + photo.year)
    b.append(picture(photo), E('span', '', String(photo.year)))
    grid.append(b)
  }
  dialog(
    say('Add a photo of ' + name(person), '加入' + name(person) + '嘅相片'),
    grid,
  )
}
function markPhoto(photo, person) {
  const frame = button('', null, 'pick-photo')
  frame.setAttribute(
    'aria-label',
    say('Tap the face or use arrow keys', '點人像或者用方向鍵'),
  )
  let position
  const description = E('p', 'muted')
  const use = button(say('Add face', '加入人像'), () => {}, 'primary')
  const here = faces.filter((f) => f.photo === photo)
  const scale = E('input')
  scale.type = 'range'
  scale.min = 1.5
  scale.max = 10
  scale.step = 0.1
  scale.value = 3.5
  scale.setAttribute('aria-label', say('Portrait zoom', '頭像大小'))
  const result = E('div', 'candidate')
  function show(x, y, z) {
    const near = here.find(
      (f) =>
        f.crop && Math.hypot(f.crop[0] - x, (f.crop[1] - y) * 0.75) < 0.067,
    )
    position = [x, y, z]
    const target = near?.crop || position
    frame.replaceChildren(marked(photo, target))
    result.replaceChildren(crop({ photo, crop: target }), description)
    use.disabled = near?.person === person
    scale.disabled = !!near
    description.textContent = near?.person
      ? use.disabled
        ? say('Already tagged.', '已有標記。')
        : say(
            'Change ' + name(near.person) + ' to ' + name(person) + ' here?',
            '將' + name(near.person) + '改為' + name(person) + '？',
          )
      : say('Add ' + name(person) + ' here?', '呢個係' + name(person) + '？')
    use.textContent = near?.person
      ? say('Change this face', '修改呢個人像')
      : say('Add face', '加入人像')
    use.onclick = () =>
      save(
        near
          ? correct(state, [{ id: near.id, from: near.person, to: person }])
          : placeFace(state, photo, person, position),
        say(
          'Face added to ' + name(person) + '.',
          '已加入' + name(person) + '。',
        ),
      )
  }
  use.disabled = true
  scale.hidden = true
  frame.append(marked(photo))
  frame.onclick = (e) => {
    const box = frame.getBoundingClientRect()
    scale.hidden = false
    if (e.detail)
      show(
        (e.clientX - box.left) / box.width,
        (e.clientY - box.top) / box.height,
        +scale.value,
      )
    else show(...(position || [0.5, 0.5, +scale.value]))
  }
  frame.onkeydown = (e) => {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    scale.hidden = false
    const [x, y] = position || [0.5, 0.5]
    const clamp = (n) => Math.max(0, Math.min(1, n))
    show(
      clamp(
        x +
          (e.key === 'ArrowLeft' ? -0.015 : e.key === 'ArrowRight' ? 0.015 : 0),
      ),
      clamp(
        y + (e.key === 'ArrowUp' ? -0.015 : e.key === 'ArrowDown' ? 0.015 : 0),
      ),
      +scale.value,
    )
  }
  scale.oninput = () => show(position[0], position[1], +scale.value)
  dialog(
    say('Tap ' + name(person) + '’s face', '點一下' + name(person) + '塊面'),
    frame,
    result,
    scale,
    use,
    button(say('Choose another photo', '揀另一張相'), () => addPhoto(person)),
  )
}

function selectFace(f) {
  if ($('#message').hasAttribute('data-warning')) {
    $('#message').removeAttribute('data-warning')
    render()
  }
  if (picked.has(f.id)) picked.delete(f.id)
  else {
    if (picked.size && selected()[0].person !== f.person) {
      $('#message').setAttribute('data-warning', '1')
      $('#message').replaceChildren(
        E(
          'span',
          '',
          say(
            'Finish this group or tap Clear before selecting another.',
            '請先處理已選人像，或者取消選取。',
          ),
        ),
      )
      $('#actions .row strong').textContent = say(
        'Select one group at a time',
        '每次只揀一組',
      )
      return
    }
    picked.add(f.id)
  }
  refreshPicked()
}
function refreshPicked() {
  for (const item of document.querySelectorAll('[data-face]')) {
    item.setAttribute('aria-pressed', String(picked.has(item.dataset.face)))
  }
  const actions = $('#actions')
  actions.hidden = !picked.size
  actions.replaceChildren()
  if (!picked.size) return
  const source = selected()[0].person
  const target = source === left ? right : left
  const count = E(
    'strong',
    '',
    say(picked.size + ' selected', '已選 ' + picked.size + ' 個'),
  )
  const row = E('div', 'row')
  row.append(
    count,
    button(say('Clear', '取消選取'), () => {
      picked.clear()
      refreshPicked()
    }),
  )
  const buttons = E('div', 'moves')
  if (source)
    buttons.append(
      button(say('Remove', '移除'), () => review(null), 'secondary'),
    )
  if (!source || mode === 'compare') {
    if (!source && mode === 'compare')
      buttons.append(button(name(right), () => review(right), 'secondary'))
    buttons.append(
      button(
        source
          ? say('Move to ' + name(target), '移去' + name(target))
          : name(left),
        () => review(target),
        'primary',
      ),
    )
  } else
    buttons.append(button(say('Move to…', '移去…'), () => review(), 'primary'))
  if (source && mode === 'compare')
    row.insertBefore(
      button(say('Not sure', '未肯定'), () => review('hold')),
      row.lastChild,
    )
  else if (!source && selected().some((f) => state.unsure[f.id]))
    row.insertBefore(
      button(say('Neither', '兩個都唔係'), () => review(null)),
      row.lastChild,
    )
  actions.append(row, buttons)
}

// A tap always works. Dragging moves the same selection through the same review step.
function draggable(button, face) {
  let pointer
  button.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY }
    button.setPointerCapture(e.pointerId)
  }
  function stop() {
    pointer?.ghost?.remove()
    document.querySelector('.drop')?.classList.remove('drop')
    pointer = null
  }
  button.onpointercancel = stop
  button.onlostpointercapture = stop
  button.onpointermove = (e) => {
    if (!pointer || pointer.id !== e.pointerId) return
    if (!pointer.ghost) {
      if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) < 9) return
      pointer.ghost = crop(face)
      pointer.ghost.classList.add('ghost')
      document.body.append(pointer.ghost)
    }
    pointer.ghost.style.left = e.clientX + 'px'
    pointer.ghost.style.top = e.clientY + 'px'
    document.querySelector('.drop')?.classList.remove('drop')
    const hit = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest('[data-target]')
    if (hit && hit.dataset.target !== face.person) hit.classList.add('drop')
  }
  button.onpointerup = (e) => {
    if (!pointer?.ghost || pointer.id !== e.pointerId) return
    const target = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest('[data-target]')?.dataset.target
    stop()
    button.dataset.drag = 'yes'
    setTimeout(() => delete button.dataset.drag, 350)
    if (
      !target ||
      face.person === target ||
      (!face.person && target === 'hold')
    )
      return
    if (!picked.has(face.id)) {
      picked.clear()
      picked.add(face.id)
    }
    refreshPicked()
    review(target)
  }
}
function tile(face, drag = false) {
  const b = button(
    '',
    () => {
      if (!b.dataset.drag) selectFace(face)
    },
    'tile',
  )
  b.dataset.face = face.id
  b.setAttribute('aria-label', name(face.person) + ' · ' + title(face))
  b.append(crop(face), E('span', 'year', String(face.photo.year)))
  if (drag) draggable(b, face)
  return b
}
function middle(id) {
  const p = feature(id)
  const b = button(
    '',
    () => {
      if (picked.size && selected()[0].person !== id) review(id)
      else portraitSettings(id)
    },
    'middle',
  )
  b.dataset.target = id
  b.setAttribute(
    'aria-label',
    say('Portrait of ' + name(id), name(id) + '嘅頭像'),
  )
  b.append(crop(p), E('strong', '', name(id)))
  return b
}
function orbit(id, second = false) {
  const compare = mode === 'compare'
  const section = E('div', second ? 'orbit other' : 'orbit')
  const items = group(id)
  const cap = compare ? 9 : 11
  const visible = items.length > cap ? items.slice(0, cap - 1) : items
  const n = Math.min(items.length, cap)
  const rotation = (large.matches ? 180 : 270) + (second ? 180 : 0)
  const arc = compare ? 254 : 360
  const step = compare ? arc / Math.max(1, n - 1) : 360 / n
  section.style.setProperty(
    '--size',
    (n >= 9 ? 15.6 : n >= 7 ? 17.4 : 19.2) + '%',
  )
  for (let i = 0; i < n; i++) {
    const angle =
      ((compare ? rotation + (i - (n - 1) / 2) * step : -90 + i * step) *
        Math.PI) /
      180
    const b = visible[i]
      ? tile(visible[i], compare)
      : button(
          '+' + (items.length - visible.length),
          () => switchTo(id, 'grid'),
          'tile more',
        )
    b.style.left = 50 + 37.7 * Math.cos(angle) + '%'
    b.style.top = 50 + 37.7 * Math.sin(angle) + '%'
    section.append(b)
  }
  section.append(middle(id))
  return section
}
function gridOf(items) {
  const node = E('div', 'face-grid')
  for (const f of items) node.append(tile(f))
  return node
}
function switchTo(id, nextMode) {
  if (right === id) right = left
  left = id
  mode = nextMode
  notice = ''
  picked.clear()
  render()
}
function render() {
  document.documentElement.lang = say('en', 'zh-Hant')
  $('#heading').textContent = say('Check faces', '核對人像')
  $('#language').textContent = say('繁體中文', 'English')
  $('#language').lang = say('zh-Hant', 'en')
  $('#close').textContent = say('Close', '關閉')
  $('#reset').textContent = say('Reset example', '還原示範')
  $('#clue').textContent = say('Show a hint', '睇提示')
  $('#hint').textContent = say(
    'The two 1984 photos under Mum show Ah Ling in red and Dad with the recorder. The little girl at dim sum in 1996 is Yan.',
    '阿媽名下兩張 1984 年嘅相，分別係著紅衫嘅阿玲同玩錄音機嘅阿爸。1996 年飲茶嗰個細路女係阿欣。',
  )
  $('#about').textContent = say(
    'Fictional family. Some matches are deliberately wrong. Changes stay in this tab.',
    '虛構家庭。示範中有幾個錯配。修改只會留喺呢個分頁。',
  )
  const modes = $('#modes')
  modes.replaceChildren()
  for (const [value, en, cn] of [
    ['circle', 'One person', '一個人'],
    ['compare', 'Compare', '比較'],
    ['grid', 'All faces', '所有人像'],
  ]) {
    const b = button(say(en, cn), () => switchTo(left, value))
    b.dataset.mode = value
    b.setAttribute('aria-pressed', String(mode === value))
    modes.append(b)
  }
  const comparing = mode === 'compare'
  const profiles = $('#profiles')
  profiles.replaceChildren()
  for (const id of comparing ? [left, right] : [left]) {
    const selector = selectPerson(
      id,
      say(
        id === left ? 'First person' : 'Second person',
        id === left ? '第一人' : '第二人',
      ),
      (next) => {
        if (id === left) switchTo(next, mode)
        else {
          right = next
          notice = ''
          picked.clear()
          render()
        }
      },
      comparing ? (id === left ? right : left) : '',
    )
    for (const option of selector.options)
      option.textContent += ' · ' + group(option.value).length
    profiles.append(selector)
  }
  const message = $('#message')
  message.replaceChildren()
  if (notice || history.length > 1)
    message.append(
      E(
        'span',
        '',
        notice || say('Your changes are in this tab.', '更改保存在呢個分頁。'),
      ),
    )
  if (history.length > 1)
    message.append(
      button(say('Undo', '復原'), () => save(null, say('Undone.', '已復原。'))),
    )
  const work = $('#work')
  work.replaceChildren()
  if (comparing) {
    const intro = E(
      'p',
      'instructions',
      say(
        'Drag a face to a portrait, or tap to select.',
        '將人像拖到頭像上，或者輕按選取。',
      ),
    )
    const map = E('div', 'venn')
    const unsure = faces.filter(
      (f) =>
        state.unsure[f.id]?.includes(left) &&
        state.unsure[f.id].includes(right),
    )
    const joint = E('div', 'joint')
    joint.dataset.target = 'hold'
    if (unsure.length) {
      const b = tile(unsure[0], true)
      b.setAttribute(
        'aria-label',
        say('Uncertain face', '未肯定嘅人像') + ' · ' + title(unsure[0]),
      )
      joint.append(b)
    }
    joint.append(
      E(
        'span',
        '',
        say('Not sure', '未肯定') +
          (unsure.length > 1 ? ' (' + unsure.length + ')' : ''),
      ),
    )
    map.append(orbit(left), orbit(right, true), joint)
    work.append(intro, map)
    if (unsure.length > 1)
      work.append(
        E('h2', '', say('Still to decide', '未肯定')),
        gridOf(unsure.slice(1)),
      )
  } else {
    work.append(
      E(
        'h2',
        '',
        say(
          'Tap anyone who isn’t ' + name(left) + '.',
          '揀出唔係' + name(left) + '嘅人像。',
        ),
      ),
    )
    if (mode === 'circle') work.append(orbit(left))
    else {
      if (group(left).length) work.append(gridOf(group(left)))
      else work.append(E('p', '', say('No faces yet.', '暫時冇人像。')))
      const other = group(null)
      if (other.length)
        work.append(
          E('h2', '', say('Waiting for a name', '未有名')),
          gridOf(other),
        )
    }
  }
  const tools = E('div', 'tools')
  const choose = (heading, action) => {
    if (!comparing) return action(left)
    dialog(
      heading,
      ...[left, right].map((person) =>
        button(name(person), () => action(person)),
      ),
    )
  }
  tools.append(
    button(say('Add a face', '加入人像'), () =>
      choose(say('Who is missing?', '要加邊位？'), addPhoto),
    ),
    button(say('Change portrait', '更換頭像'), () =>
      choose(say('Whose portrait?', '換邊個嘅頭像？'), portraitSettings),
    ),
  )
  work.append(tools)
  refreshPicked()
}
$('#language').onclick = () => {
  zh = !zh
  render()
}
$('#clue').onclick = () => ($('#hint').hidden = !$('#hint').hidden)
$('#reset').onclick = () => {
  history = [fresh()]
  try {
    sessionStorage.removeItem(storageKey)
  } catch {
    /* storage disabled */
  }
  state = history[0]
  faces = indexFaces(state)
  left = 'mum'
  right = 'ling'
  picked.clear()
  notice = ''
  render()
  window.scrollTo(0, 0)
}
large.addEventListener('change', render)
render()
