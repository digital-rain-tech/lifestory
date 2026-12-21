#!/usr/bin/env node
import { renderFolder, verifyFolder } from './folder.js'

const usage = `Usage:
  lifestory-album verify <folder>   Check every file against checksums.txt
  lifestory-album render <folder>   Rebuild index.html and messages.txt from album.json`

const [command, dir, ...rest] = process.argv.slice(2)
if (!dir || rest.length || (command !== 'verify' && command !== 'render')) {
  console.error(usage)
  process.exit(2)
}

try {
  if (command === 'render') {
    await renderFolder(dir)
    console.log('Wrote index.html and messages.txt')
  } else {
    const { bad, missing } = await verifyFolder(dir)
    for (const file of bad) console.error('Changed: ' + file)
    for (const file of missing) console.error('Missing: ' + file)
    if (bad.length || missing.length) process.exit(1)
    console.log('All files match checksums.txt')
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e))
  process.exit(1)
}
