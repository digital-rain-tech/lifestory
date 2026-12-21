// Switch designs without resetting the current photo, language or audio.
{
  const url = new URL(location.href)
  const compare = url.searchParams.has('compare')
  const variant = url.searchParams.get(compare ? 'compare' : 'look')
  const choices = document.querySelector('.compare')
  const buttons = [...choices.querySelectorAll('button')]
  const theme = document.querySelector('meta[name="theme-color"]')

  function showLook(name) {
    const original = name === 'original'
    if (original) delete document.documentElement.dataset.look
    else document.documentElement.dataset.look = name
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.value === name))
    }
    theme.content = original
      ? '#144d97'
      : getComputedStyle(document.body).getPropertyValue('--paper').trim()
    document.title =
      'LifeStory · Ah Ling’s family' +
      (original ? '' : ' · ' + name[0].toUpperCase() + name.slice(1))
  }

  if (compare) {
    choices.classList.add('visible')
    for (const button of buttons) {
      button.onclick = () => {
        showLook(button.value)
        url.searchParams.set('compare', button.value)
        history.replaceState(null, '', url)
      }
    }
  }
  if (buttons.some((button) => button.value === variant)) showLook(variant)
  else if (compare) showLook('denim')
}
