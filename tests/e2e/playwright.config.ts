import { devices } from '@playwright/test';
import site from './site.config.ts';
import { defineE2E } from './standards/config.ts';

/*
 * Smoke tests run against the production build in CI. The screenshot tests (screens/) are
 * local-only: canvas antialiasing differs between operating systems, so the baselines only hold
 * on the machine that recorded them. Run them with `pnpm test:screens`.
 */
export default defineE2E(site, {
  fullyParallel: true,
  // The pages print their scenes in software WebGL; four at once starve each other.
  workers: 2,
  timeout: 60_000,
  ignore: ['screens/**'],
  extraProjects: [
    {
      name: 'screens',
      testMatch: 'screens/**/*.spec.ts',
      use: { ...devices['Desktop Chrome'], channel: 'chrome', deviceScaleFactor: 1 },
    },
  ],
});
