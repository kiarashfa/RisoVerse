import { expect, test } from '@playwright/test';

/*
 * Pixel baselines, local only (see playwright.config.ts). Reduced motion stops the boil
 * and the tour so every capture is the same printed frame.
 */
test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });

test('catalogue sheet', async ({ page }) => {
  await page.goto('./');
  await page.waitForTimeout(3000);
  await expect(page).toHaveScreenshot('catalogue.png', { maxDiffPixelRatio: 0.01 });
});

test('the matrix sheet, fitted', async ({ page }) => {
  await page.goto('titles/the-matrix/');
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (window as unknown as { risoverse: { stats: { printMs: number | null } } }).risoverse.stats
              .printMs,
        ),
      { timeout: 30_000 },
    )
    .not.toBeNull();
  await page.waitForTimeout(500);
  await expect(page).toHaveScreenshot('the-matrix.png', { maxDiffPixelRatio: 0.01 });
});
