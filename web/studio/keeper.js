import { current as shown, showReader, hideReader } from './blue.js'
import { preparePhoto } from './metadata.js'
import { album, family } from './memories.js'

// The editor only changes this page's copy of the fictional album.
export function organize(preview) {
  document.body.append(
    document.querySelector('#organizer').content.cloneNode(true),
  )
  const desk = document.querySelector('#keeper')
  const el = (selector) => desk.querySelector(selector)
  const initial = structuredClone(album)
  const form = el('#record')
  const search = el('#find')
  const shelf = el('#shelf')
  const sound = el('audio')
  const add = el('#add')
  const selected = el('#tags')
  const year = el('#year')
  const added = el('#added')
  let current

  function people() {
    selected.replaceChildren()
    add.replaceChildren(new Option('Add someone…', ''))
    for (const [id, who] of Object.entries(family)) {
      if (!(id in current.faces)) {
        add.add(new Option(who.name[0] + ' · ' + who.fullName, id))
        continue
      }
      const tag = document.createElement('button')
      tag.type = 'button'
      tag.textContent = who.name[0] + ' ×'
      tag.setAttribute(
        'aria-label',
        'Remove ' + who.name[0] + ' from this photo',
      )
      tag.onclick = () => {
        delete current.faces[id]
        people()
        results()
        add.focus()
      }
      selected.append(tag)
    }
  }

  // The two years on this example come from different sources. No model
  // runs in the browser. Reopening the source notes never reapplies an edit.
  const print = preparePhoto([
    {
      field: 'taken',
      value: '1984',
      source: 'inscription',
      quote: 'Dad’s shop, Yau Ma Tei, 1984',
    },
    {
      field: 'digitized',
      value: '2025',
      source: 'copy',
      quote: 'Photographed the print in 2025.',
    },
    {
      field: 'person',
      value: 'Yan',
      source: 'transcript',
      quote: 'Yan, look at this one.',
    },
  ])
  function sources(photo) {
    const panel = el('#suggestions')
    panel.hidden = photo.id !== 'shop'
    panel.open = false
    const holder = el('#proposals')
    holder.replaceChildren()
    if (panel.hidden) return
    for (const row of print.draft) {
      const label = row.field === 'taken' ? 'Back of the print' : 'Copy record'
      const item = document.createElement('div')
      const heading = document.createElement('strong')
      heading.textContent = label + ' · ' + row.value
      const quote = document.createElement('p')
      quote.textContent = '“' + row.quote + '”'
      item.append(heading, quote)
      holder.append(item)
    }
  }

  // A different title is an optional edit beside the original words.
  // Never replace the family's title because the transcript changed.
  const noteTitle = el('#note-title')
  noteTitle.onclick = () => {
    if (current.id !== 'shop') return
    const title = el('#headline')
    title.value = 'Seven minutes fast'
    title.dispatchEvent(new Event('input', { bubbles: true }))
    title.focus()
  }

  function select(photo) {
    current = photo
    sound.pause()
    sound.src = photo.sound
    el('#transcript').textContent = photo.en
    noteTitle.hidden =
      photo.id !== 'shop' ||
      !photo.en.toLowerCase().includes('seven minutes fast')
    el('.recording details').open = false
    el('#show-photo img').src = photo.src
    el('#headline').value = photo.title[0]
    el('#location').value = photo.town[0]
    year.value = photo.year
    added.value = photo.copyYear
    sources(photo)
    for (const input of form.querySelectorAll('textarea, input'))
      input.setCustomValidity('')
    el('#source').textContent =
      photo.source === 'Scanned print' || photo.source === 'Hand-tinted print'
        ? 'Year scanned'
        : photo.source === 'Photo of a print'
          ? 'Print copied'
          : 'Year added'
    people()
    results(true)
  }

  function results(reveal = false) {
    const terms = search.value.trim().toLowerCase().split(/\s+/)
    const key = el('#sort').value
    const named = Object.keys(family).find((id) =>
      family[id].name.some(
        (n) => n.toLowerCase() === search.value.trim().toLowerCase(),
      ),
    )
    const matches = album
      .filter((p) => {
        if (named) return named in p.faces
        const names = Object.keys(p.faces).flatMap((id) => [
          ...family[id].name,
          family[id].fullName,
        ])
        const fields = [
          ...p.title,
          ...p.town,
          ...names,
          p.year,
          p.copyYear,
          p.source,
        ]
          .join(' ')
          .toLowerCase()
        return terms.every((t) => fields.includes(t))
      })
      .sort((a, b) => a[key] - b[key])
    el('#results').textContent =
      matches.length === 0
        ? 'No matches. Try a different name or year.'
        : matches.length +
          (matches.length === 1 ? ' photo' : ' photos') +
          ' by year ' +
          (key === 'year' ? 'taken' : 'added')
    const { scrollLeft, scrollTop } = shelf
    shelf.replaceChildren(
      ...matches.map((photo) => {
        const button = document.createElement('button')
        button.setAttribute('aria-current', String(photo === current))
        button.setAttribute('aria-label', photo.title[0] + ', ' + photo[key])
        const img = document.createElement('img')
        img.alt = ''
        img.loading = 'lazy'
        img.src = photo.src
        const label = document.createElement('span')
        label.textContent = photo.title[0]
        const date = document.createElement('small')
        date.textContent = photo[key]
        label.append(date)
        button.append(img, label)
        button.onclick = () => {
          if (form.reportValidity()) {
            select(photo)
            shelf
              .querySelector('[aria-current="true"]')
              ?.focus({ preventScroll: true })
          }
        }
        return button
      }),
    )
    shelf.scrollLeft = scrollLeft
    shelf.scrollTop = scrollTop
    const active = shelf.querySelector('[aria-current="true"]')
    if (reveal && active) {
      shelf.scrollLeft =
        active.offsetLeft - (shelf.clientWidth - active.offsetWidth) / 2
      shelf.scrollTop =
        active.offsetTop - (shelf.clientHeight - active.offsetHeight) / 2
    }
  }

  add.onchange = () => {
    if (!add.value) return
    current.faces[add.value] =
      initial.find((p) => p.id === current.id).faces[add.value] ?? null
    people()
    results()
  }
  search.oninput = () => {
    results()
    shelf.scrollTo(0, 0)
  }
  el('#sort').onchange = () => results(true)
  form.oninput = () => {
    for (const field of form.querySelectorAll('textarea')) {
      field.setCustomValidity(field.value.trim() ? '' : 'Enter a value.')
    }
    added.setCustomValidity(
      Number(added.value) < Number(year.value) && added.value.length === 4
        ? 'A copy cannot be older than the original photo.'
        : '',
    )
    if (!form.checkValidity()) return
    current.title[0] = el('#headline').value.trim()
    current.town[0] = el('#location').value.trim()
    current.year = Number(year.value)
    current.copyYear = Number(added.value)
    results()
  }
  el('#reset').onclick = () => {
    Object.assign(
      current,
      structuredClone(initial.find((p) => p.id === current.id)),
    )
    select(current)
  }
  form.onsubmit = (event) => {
    event.preventDefault()
    sound.pause()
    desk.hidden = true
    preview(current)
  }
  el('#preview').onclick = el('#show-photo').onclick = () =>
    form.requestSubmit()
  return (photo) => {
    desk.hidden = false
    select(photo)
    if (!shelf.querySelector('[aria-current="true"]')) {
      search.value = ''
      results(true)
    }
    window.scrollTo(0, 0)
  }
}

const edit = organize(showReader)
function showDesk() {
  hideReader()
  document.documentElement.lang = 'en'
  document.title = 'Record keeper · LifeStory'
  edit(shown)
}
document.querySelector('#return').onclick = showDesk
// A temporary edit cannot be shared. Only the original story is public.
document.querySelector('#share').hidden = true
document.querySelector('#more').hidden = true
showDesk()
