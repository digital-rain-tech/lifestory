import {
  expect,
  type APIRequestContext,
  type Page,
  type TestInfo,
} from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { accessCode } from '../lib/auth'
import type { Album } from '../lib/model'
import type { Result } from '../lib/actions'
export const origin = process.env.LIFESTORY_ORIGIN!
export const headers = { origin }
export const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
export const endpoint = (space?: string) =>
  '/api/album' + (space ? '?space=' + space : '')
export async function owner(page: Page) {
  const login = await page.request.post('/api/session', {
    headers,
    data: { code: accessCode() },
  })
  expect(login.ok()).toBe(true)
}
export const snapshot = async (
  api: APIRequestContext,
  space?: string,
): Promise<Album> => {
  const res = await api.get(endpoint(space))
  expect(res.status()).toBe(200)
  return res.json()
}
export const change = async (
  api: APIRequestContext,
  data: object,
  space?: string,
  file?: string,
  status = 201,
): Promise<Result> => {
  const media = file
    ? {
        name: file,
        buffer: await readFile('public/ah-ling/' + file),
        mimeType: file.endsWith('.mp4')
          ? 'video/mp4'
          : file.endsWith('.mp3')
            ? 'audio/mpeg'
            : 'image/webp',
      }
    : null
  const r = await api.post(endpoint(space), {
    headers,
    multipart: {
      data: JSON.stringify(data),
      ...(media ? { file: media } : {}),
    },
  })
  const body = await r.json()
  expect(r.status(), body.error ?? 'Album action').toBe(status)
  return body
}
export async function checkSizes(page: Page, info: TestInfo, name: string) {
  for (const [width, height] of [
    [1440, 900],
    [900, 760],
    [768, 900],
    [390, 844],
    [320, 700],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(
        [...document.images]
          .filter((i) => i.loading !== 'lazy')
          .map((i) => i.decode()),
      )
    })
    await page.evaluate(
      async () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )
    await page.screenshot({
      animations: 'disabled',
      path: info.outputPath(name + width + '.jpg'),
      type: 'jpeg',
      quality: 90,
      fullPage: true,
    })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }
}
