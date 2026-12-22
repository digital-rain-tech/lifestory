import { expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { button, headers, change } from './private-fixture'

export type Fixture = { mime: string; parts: string[] }
export const fixture = async () =>
  JSON.parse(
    await readFile('tests/fixtures/interrupted-visit.json', 'utf8'),
  ) as Fixture

export const create = async (page: Page, title = 'A visit') =>
  (
    await change(page.request, {
      type: 'newAlbum',
      title,
      kind: 'family',
      dedication: '',
    })
  ).id!
export async function invite(
  page: Page,
  space: string,
  member: Page,
  authority = 'contributor',
) {
  const { token } = await change(
    page.request,
    { type: 'invite', authority, label: 'Mei' },
    space,
  )
  const joined = await member.request.post('/api/session', {
    headers,
    data: { invite: token },
  })
  expect(joined.status()).toBe(200)
  return (await joined.json()).returnCode as string
}
export const openRecorder = async (page: Page, space?: string) => {
  await page.goto('/album' + (space ? '?space=' + space : '') + '#roles')
  await button(page, 'Record a story').click()
  await expect(button(page, 'Start recording')).toBeVisible()
}
export const saved = (page: Page) =>
  page.getByRole('region', { name: /^Private visit,/ })
export const listen = (page: Page) => button(page, 'Listen and choose a part')

// Leave behind exactly what a killed browser would, a part still marked as
// recording and no closing data. The app must already have made the database.
export const seed = (page: Page, album: string, actor: string, data: Fixture) =>
  page.evaluate(
    async ({ album, actor, data }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const r = indexedDB.open('lifestory-visits', 1)
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error)
      })
      const visit = crypto.randomUUID()
      const segment = crypto.randomUUID()
      const tx = db.transaction(['visits', 'parts'], 'readwrite')
      let bytes = 0
      data.parts.forEach((text, seq) => {
        const part = Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
        bytes += part.length
        tx.objectStore('parts').add({ visit, segment, seq, data: part.buffer })
      })
      tx.objectStore('visits').add({
        version: 1,
        id: visit,
        album,
        actor,
        createdAt: Date.now(),
        segments: [
          {
            id: segment,
            mime: data.mime,
            startedAt: Date.now(),
            parts: data.parts.length,
            bytes,
            state: 'recording',
            reason: null,
            verifiedMs: 0,
            checked: false,
            missingMs: 0,
          },
        ],
      })
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error)
      })
      db.close()
    },
    { album, actor, data },
  )
export const stored = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open('lifestory-visits', 1)
      r.onsuccess = () => resolve(r.result)
    })
    const tx = db.transaction(['visits', 'parts'])
    const counts = await Promise.all(
      ['visits', 'parts'].map(
        (name) =>
          new Promise<number>((resolve) => {
            const r = tx.objectStore(name).count()
            r.onsuccess = () => resolve(r.result)
          }),
      ),
    )
    db.close()
    return counts
  })

// Which of the fixture's tones is loudest at a time in a 16 kHz mono WAV?
export function tone(wav: Buffer, at: number) {
  const power = (hz: number) => {
    let re = 0,
      im = 0
    for (let i = 0; i < 3200; i++) {
      const v = wav.readInt16LE(44 + 2 * (Math.round(at * 16000) + i))
      re += v * Math.cos((2 * Math.PI * hz * i) / 16000)
      im += v * Math.sin((2 * Math.PI * hz * i) / 16000)
    }
    return re * re + im * im
  }
  const all = Array.from({ length: 9 }, (_, n) => power(400 + 200 * n))
  return all.indexOf(Math.max(...all))
}

export const recordingNow = (page: Page) =>
  page.getByText(/^Saved on this device\. Playable to/)
