import { defineConfig } from '@playwright/test'
const origin = 'http://127.0.0.1:3417'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 180000,
  expect: { timeout: 7500 },
  fullyParallel: true,
  workers: 3,
  use: {
    baseURL: origin,
    channel: process.env.CHROME_CHANNEL || undefined,
    actionTimeout: 7500,
    headless: true,
  },
  webServer: {
    command: 'next dev --hostname 127.0.0.1 --port 3417',
    url: origin,
    reuseExistingServer: process.env.REUSE_LOCAL === '1',
    timeout: 90000,
  },
  reporter: 'list',
})
