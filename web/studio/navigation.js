const nav = document.getElementById('demo-navigation')
const links = [
  ['Family tree', '/demo#tree/ling/shop', '家譜'],
  ['Record keeper', '/preview/keeper.html', '相簿管理'],
  ['Check faces', '/preview/faces.html', '核對人像'],
  ['Source', '/lifestory-source.zip', '源碼'],
]
// The album has its own tree tab that preserves the current person and photo.
if (location.pathname === '/demo') links.shift()
for (const [label, url] of links) {
  const a = document.createElement('a')
  a.href = url
  if (url.endsWith('.zip')) a.download = ''
  a.textContent = label
  if (a.pathname === location.pathname) a.setAttribute('aria-current', 'page')
  nav.append(a)
}

const close = document.createElement('button')
close.textContent = 'End demo'
close.onclick = async () => {
  close.disabled = true
  try {
    const response = await fetch('/api/demo-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'close' }),
    })
    if (!response.ok) throw Error('Could not end access')
    try {
      sessionStorage.removeItem('lifestory:fictional-face-check:v1')
    } catch {
      /* storage disabled */
    }
    location.replace('/')
  } catch {
    close.disabled = false
    close.textContent = 'Try ending demo again'
  }
}
nav.append(close)
function language() {
  const zh = document.documentElement.lang === 'zh-Hant'
  nav.querySelectorAll('a').forEach((item, index) => {
    item.textContent = links[index][zh ? 2 : 0]
  })
  close.textContent = zh ? '結束示範' : 'End demo'
}
language()
new MutationObserver(language).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['lang'],
})
// A saved page in the browser's back/forward cache must re-check access.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload()
})
