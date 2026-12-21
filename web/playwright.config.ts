import { defineConfig } from '@playwright/test'
const url = process.env.LIFESTORY_ORIGIN
if (
  !process.env.LIFESTORY_TEST_MEDIA ||
  !process.env.LIFESTORY_TEST_SOCKET ||
  !url?.startsWith('http://127.0.0.1:') ||
  url.endsWith(':3187')
)
  throw Error(
    'Use the isolated test server. Never run this against a family album.',
  )
const webkit = process.env.LIFESTORY_TEST_BROWSER === 'webkit'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 12000 },
  use: {
    baseURL: url,
    browserName: webkit ? 'webkit' : 'chromium',
    launchOptions: webkit
      ? {}
      : {
          executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
          args: [
            '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream',
          ],
        },
    permissions: webkit
      ? []
      : ['microphone', 'clipboard-read', 'clipboard-write'],
  },
  reporter: 'list',
  outputDir: 'test-results',
})
