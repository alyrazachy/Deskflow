import { defineConfig, devices } from '@playwright/test';

/**
 * E2E tests run against the web app (default http://localhost:3001) which talks to the
 * DeskFlow API (seeded with `npm run seed` in the repository root).
 * Set E2E_BASE_URL to test a deployed URL, e.g. https://deskflow.vercel.app
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3001';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: 'npm run dev', url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
