import type { Page } from '@playwright/test'
import { issueDemo, demoCookie } from '../lib/auth'

// The isolated suite creates its own local-only signer and Unix socket.
// The email flow is exercised end to end in demo-access.spec.ts.
export async function verifiedBrowser(page: Page) {
  const url = process.env.LIFESTORY_ORIGIN!
  if (
    !url.startsWith('http://127.0.0.1:') ||
    !process.env.LIFESTORY_TEST_SOCKET
  )
    throw new Error('Isolated tests only')
  await page.context().addCookies([
    {
      name: demoCookie(),
      value: issueDemo(),
      url,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ])
}
