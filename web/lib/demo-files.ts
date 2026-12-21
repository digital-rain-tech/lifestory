import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NextResponse, type NextRequest } from 'next/server'
import { demoCookie, origin, validDemo } from './auth'
import { privacy } from './http'

const pages = {
  'demo.html': 'demo',
  'keeper.html': 'keeper',
  'faces.html': 'faces',
} as const

const assets = new Set([
  'keeper.js',
  'metadata.js',
  'keeper.css',
  'faces.js',
  'faces.css',
  'face-review.js',
  'navigation.js',
  'navigation.css',
])
const fileText = (file: string) =>
  readFile(join(process.cwd(), 'studio', file), 'utf8')

export async function demoFile(req: NextRequest, file: string) {
  // Gate the actual documents, modules and CSS, including formerly public URLs.
  // No arbitrary paths, public client bundles or static file rewrites.
  const destination = Object.hasOwn(pages, file)
    ? pages[file as keyof typeof pages]
    : null
  if (!destination && !assets.has(file))
    return new Response(null, { status: 404, headers: privacy })
  if (!validDemo(req.cookies.get(demoCookie())?.value)) {
    if (!destination)
      return new Response(null, { status: 401, headers: privacy })
    const url = new URL('/access', origin())
    if (destination !== 'demo') url.searchParams.set('next', destination)
    return NextResponse.redirect(url, { status: 307, headers: privacy })
  }
  let body = await fileText(file)
  if (file === 'keeper.html') {
    const reader = await readFile(
      join(process.cwd(), 'public/preview/blue.html'),
      'utf8',
    )
    body = reader
      .replace('/preview/blue.js', '/preview/keeper.js')
      .replace(
        '</head>',
        '<link rel="stylesheet" href="/preview/keeper.css"></head>',
      )
      .replace(
        '<main id="reader">',
        '<main id="reader" hidden><button id="return">‹ Back to organizing</button>',
      )
      .replace('</body>', body + '</body>')
  }
  if (destination) {
    body = body.replace(
      '<body>',
      '<body><link rel="stylesheet" href="/preview/navigation.css"><script type="module" src="/preview/navigation.js"></script><nav id="demo-navigation" aria-label="Full demo"></nav>',
    )
  }
  const type = destination
    ? 'text/html'
    : file.endsWith('.js')
      ? 'text/javascript'
      : 'text/css'
  return new Response(body, {
    headers: {
      ...privacy,
      'Content-Type': type + '; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    },
  })
}
