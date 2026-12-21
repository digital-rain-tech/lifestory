// Keep the full demo bundle outside public/ and Next's public client chunks.
// Only the explicit local offline export embeds the fictional media.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = dirname(fileURLToPath(import.meta.url))
const offline = process.argv[2] === '--offline'
const target = offline
  ? resolve(
      process.argv[3] || join(web, '../.artifacts/Seven-Minutes-Fast.html'),
    )
  : join(web, 'studio/demo.html')
const read = (name) => readFileSync(join(web, name), 'utf8')
const data = (name, mime) =>
  'data:' + mime + ';base64,' + readFileSync(join(web, name)).toString('base64')
const files = {}
if (offline) {
  for (const name of [
    'sisters',
    'tea',
    'parents',
    'roof',
    'banquet',
    'teens',
    'shop',
    'travel',
    'tape',
    'toronto',
    'ny',
    'reunion',
    'california',
    'return',
    'window',
  ]) {
    files[name + '.webp'] = data(
      'public/ah-ling/' + name + '.webp',
      'image/webp',
    )
  }
  for (const name of ['lau', 'ling', 'clock', 'rain', 'till', 'notes']) {
    files[name + '.mp3'] = data('public/ah-ling/' + name + '.mp3', 'audio/mpeg')
  }
  files['watchmaker.mp4'] = data('public/ah-ling/watchmaker.mp4', 'video/mp4')
}
const fonts = [
  [
    'DM Sans Variable',
    '@fontsource-variable/dm-sans',
    'dm-sans-latin-wght-normal',
    '100 1000',
    'normal',
  ],
  ['Caveat', '@fontsource/caveat', 'caveat-latin-500-normal', '500', 'normal'],
]
const type = fonts
  .map(
    ([family, dir, name, weight, style]) =>
      '@font-face{font-family:"' +
      family +
      '";font-weight:' +
      weight +
      ';font-style:' +
      style +
      ';src:url(' +
      data('node_modules/' + dir + '/files/' + name + '.woff2', 'font/woff2') +
      ') format("woff2")}',
  )
  .join('')
const licenses = [
  ...new Set(fonts.map(([, dir]) => read('node_modules/' + dir + '/LICENSE'))),
].join('\n')
const style = [
  'public/preview/palette.css',
  'app/style.css',
  'app/ring.css',
  'app/demo/demo.css',
]
  .map(read)
  .join('\n')
const app = await build({
  absWorkingDir: web,
  bundle: true,
  write: false,
  jsx: 'automatic',
  minify: true,
  format: 'iife',
  legalComments: 'inline',
  target: 'es2022',
  define: { 'process.env.NODE_ENV': '"production"' },
  stdin: {
    resolveDir: web,
    loader: 'tsx',
    contents: `import {createRoot} from "react-dom/client";import AhLing from "./components/demo/album";createRoot(document.getElementById("root")).render(<AhLing home="${offline ? '' : '/'}" />);`,
  },
})
const js = app.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
mkdirSync(dirname(target), { recursive: true })
writeFileSync(
  target,
  '<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow,noarchive"><link rel="icon" href="' +
    data('app/icon.svg', 'image/svg+xml') +
    '"><title>Seven Minutes Fast · LifeStory</title><style>' +
    type +
    style +
    '</style><body><div id="root"></div>' +
    (offline
      ? '<div class="source-offer"><a download="lifestory-source.zip" href="' +
        data('public/lifestory-source.zip', 'application/zip') +
        '">Source code and licenses (AGPLv3)</a></div>'
      : '') +
    '<script>' +
    (offline ? 'const ALBUM_FILES=' + JSON.stringify(files) + ';' : '') +
    js +
    '</script><!-- ' +
    licenses.replaceAll('--', '—') +
    ' --></body></html>',
)
console.log(target)
