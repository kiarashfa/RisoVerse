import { defineConfig, devices } from '@playwright/test';

const PORT = 4329;
const BASE = process.env.BASE_PATH || '/RisoVerse';

/*
 * Smoke tests run against the production build in CI. Screenshot tests are local-only:
 * canvas antialiasing differs between operating systems, so baselines only hold on the
 * machine that recorded them.
 */
export default defineConfig({
  testDir: '../tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  outputDir: '../test-results',
  use: {
    baseURL: `http://localhost:${PORT}${BASE}/`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'smoke', testDir: '../tests/e2e', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'screens',
      testDir: '../tests/screens',
      use: { ...devices['Desktop Chrome'], deviceScaleFactor: 1 },
    },
  ],
  webServer: {
    command: `pnpm preview --port ${PORT}`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
});
