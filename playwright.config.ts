/// <reference types="node" />
import { defineConfig, devices } from '@playwright/test';

const ci = !!process.env.CI;
const port = 4331;

/**
 * Browser tests of the real web build (npm run test:e2e:build). The page's /api calls
 * are answered by the tests, and nothing leaves this machine; see e2e/fixtures.ts.
 */
export default defineConfig({
  testDir: './e2e/tests',
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  workers: ci ? 2 : undefined,
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    locale: 'en-PH',
    // A visitor abroad: the app's days have to stay Manila's.
    timezoneId: 'America/Los_Angeles',
    // The worker would make requests the tests can't see.
    serviceWorkers: 'block',
    launchOptions: {
      // The second lock on the door: this browser can't look up any host.
      args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'],
    },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] }, testMatch: /(search|accessibility)\.spec\.ts/ },
  ],
  webServer: { command: `node e2e/serve.mjs ${port}`, url: `http://127.0.0.1:${port}`, reuseExistingServer: false },
});
