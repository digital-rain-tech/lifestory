/** @param {string} url */
export function isLocalAddress(url) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)
}

// The only share targets are the homepage and a fictional public memory.
// Never forward the current URL, which may contain an invitation or an access link.
export function storyUrl(memory = '', chinese = false) {
  const url = new URL(
    '/',
    typeof location === 'undefined' ? 'http://127.0.0.1:3187' : location.origin,
  )
  if (/^[a-z]{1,24}$/.test(memory)) {
    url.pathname = '/preview/blue.html'
    url.searchParams.set('memory', memory)
    if (chinese) url.searchParams.set('lang', 'zh')
  }
  return url.href
}

/** @param {string} url @param {string} text */
export async function shareStory(url, text) {
  if (!isLocalAddress(url) && navigator.share) {
    try {
      await navigator.share({ title: 'LifeStory', text, url })
      return 'sent'
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError')
        return 'cancelled'
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    return 'copied'
  } catch {
    return 'manual'
  }
}
