import { defineConfig, devices } from '@playwright/test';
import { GOOGLE_URL } from './e2e/google';
import { GOOGLE } from './src/test/google';

const PORT = 3100;

/** Runs the built app against an empty database. DATABASE_URL has to point at one. */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.test.ts',
  forbidOnly: true,
  workers: 1,
  // One test walks through the whole app, and GitHub's machines are slow.
  timeout: 90_000,
  reporter: 'list',
  use: {
    ...devices['iPhone 15'],
    // The passkey stand-in needs Chromium. The phone's screen size and touch stay.
    defaultBrowserType: 'chromium',
    baseURL: `http://localhost:${PORT}`,
    timezoneId: 'Pacific/Auckland',
  },
  webServer: {
    command: `node scripts/migrate.mjs && npx next start --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    env: {
      APP_ORIGIN: `http://localhost:${PORT}`,
      GOOGLE_STAND_IN: GOOGLE_URL,
      GOOGLE_CLIENT_ID: GOOGLE.clientId,
      GOOGLE_CLIENT_SECRET: GOOGLE.clientSecret,
      OWNER_EMAIL: 'owner@example.com',
    },
  },
});
