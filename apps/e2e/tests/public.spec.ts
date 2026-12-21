import { PUBLIC_HANDLE, PUBLIC_MOVIE, PUBLIC_REVIEW } from '../fixtures.js';
import { expect, test } from './test.js';

const profile = `/u/${PUBLIC_HANDLE}/`;

test('opens a public profile and its movie review without signing in', async ({ page }) => {
  await page.goto(profile);
  await expect(page.getByRole('heading', { name: `@${PUBLIC_HANDLE}`, exact: true })).toBeVisible();
  await page.getByRole('link', { name: new RegExp(PUBLIC_MOVIE) }).click();
  await expect(page).toHaveURL(/\/u\/biblioteca-de-prueba\/movie\/\d+/);
  await expect(page.getByRole('heading', { name: PUBLIC_MOVIE })).toBeVisible();
  await expect(page.getByText(PUBLIC_REVIEW, { exact: true })).toBeVisible();
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website');
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    'content',
    new RegExp(PUBLIC_MOVIE),
  );
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute(
    'content',
    `@${PUBLIC_HANDLE}`,
  );
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    'content',
    new RegExp(PUBLIC_REVIEW),
  );
});

test('publishes a linked RSS feed containing the completed movie', async ({ page }) => {
  await page.goto(profile);
  const feedLink = page.getByRole('link', { name: /RSS/i }).first();
  await expect(feedLink).toHaveAttribute('href', `${profile}feed.xml`);
  const response = await page.goto(`${profile}feed.xml`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()['content-type']).toMatch(/^application\/rss\+xml/);
  const feed = await response!.text();
  expect(feed).toContain('<rss version="2.0"');
  expect(feed).toContain(`<title>${PUBLIC_MOVIE}</title>`);
  expect(feed).toContain(PUBLIC_REVIEW);
});

test('returns a 404 for a missing app bundle', async ({ page }) => {
  const response = await page.goto('/assets/missing-smoke-test.js');
  expect(response?.status()).toBe(404);
  expect(response?.headers()['content-type']).toMatch(/^application\/json/);
});

test('serves the advertised account preview image without signing in', async ({
  page,
  baseURL,
}) => {
  const crawler = { 'user-agent': 'TelegramBot (like TwitterBot)' };
  await page.goto(profile);
  const image = page.locator('meta[property="og:image"]');
  const href = new URL((await image.getAttribute('content'))!);
  expect(href.origin).toBe(baseURL);
  expect(href.pathname).toBe(`${profile}preview.png`);
  expect(href.searchParams.get('v')).toMatch(/^(generic-\d+|[a-f0-9]{64})$/);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    'content',
    'summary_large_image',
  );
  const png = await page.request.get(href.href, { headers: crawler });
  expect(png.status()).toBe(200);
  expect(png.headers()['content-type']).toBe('image/png');
  const bytes = await png.body();
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630]);
});
