import { expect, test, type Page } from '@playwright/test';

/** Fails the test on console errors, page errors or requests to any other origin. */
function guard(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (
      !['localhost', '127.0.0.1'].includes(url.hostname) &&
      url.protocol !== 'data:' &&
      url.protocol !== 'blob:'
    )
      problems.push(`foreign request: ${r.url()}`);
  });
  return problems;
}

type Stats = { scenesPrinted: number; sceneCount: number; tourPhase: string; focus: number | null };
const stats = (page: Page) =>
  page.evaluate(() => (window as unknown as { risoverse: { stats: Stats } }).risoverse.stats);

test('landing lists the titles and opens one', async ({ page }) => {
  const problems = guard(page);
  await page.goto('./');
  await expect(page).toHaveTitle(/RisoVerse/);
  const plate = page.getByRole('link', { name: /The Matrix/ });
  await expect(plate).toBeVisible();
  await expect(page.getByText('In the press').first()).toBeVisible();
  await plate.click();
  await page.waitForURL(/titles\/the-matrix\/$/);
  expect(problems).toEqual([]);
});

test('title page prints, tours, and goes back on Escape', async ({ page }) => {
  const problems = guard(page);
  await page.goto('titles/the-matrix/');
  await expect(page).toHaveTitle(/The Matrix, scene by scene/);
  await expect(page.getByRole('link', { name: 'Back to the catalogue' })).toBeVisible();
  await expect
    .poll(async () => (await stats(page)).scenesPrinted, { timeout: 30_000 })
    .toBeGreaterThan(0);
  await expect
    .poll(async () => (await stats(page)).tourPhase, { timeout: 20_000 })
    .toMatch(/flying|holding/);
  await expect.poll(async () => (await stats(page)).focus, { timeout: 20_000 }).not.toBeNull();
  await expect(page.locator('section.card.in')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.waitForURL(/\/RisoVerse\/$|\/$/);
  expect(problems).toEqual([]);
});

test('keyboard controls and reduced motion', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const problems = guard(page);
  await page.goto('titles/the-matrix/');
  await expect.poll(async () => (await stats(page)).scenesPrinted, { timeout: 30_000 }).toBe(19);
  await page.waitForTimeout(6000);
  expect((await stats(page)).tourPhase).toBe('off');
  const zoom = () =>
    page.evaluate(
      () =>
        (window as unknown as { risoverse: { stats: { view: { zoom: number } } } }).risoverse.stats
          .view.zoom,
    );
  const z0 = await zoom();
  await page.keyboard.press('+');
  expect(await zoom()).toBeGreaterThan(z0);
  await page.keyboard.press('0');
  await expect.poll(zoom).toBeCloseTo(z0, 3);
  expect(problems).toEqual([]);
  await context.close();
});
