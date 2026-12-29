import { gzipSync } from 'node:zlib';
import { expect, signIn, test } from './test.js';

const TITLE = 'El huerto & <el reloj>';
const EXPORT = `<?xml version="1.0" encoding="UTF-8" ?>
<myanimelist><myinfo><user_name>nadie</user_name></myinfo>
<anime><series_animedb_id>999999999</series_animedb_id><series_title><![CDATA[${TITLE}]]></series_title><series_type>Movie</series_type><series_episodes>1</series_episodes><my_watched_episodes>1</my_watched_episodes><my_start_date>0000-00-00</my_start_date><my_finish_date>2024-02-03</my_finish_date><my_score>9</my_score><my_status>Completed</my_status></anime>
</myanimelist>`;

test('reads a compressed MyAnimeList export and shows it without writing', async ({ page }) => {
  await signIn(page);
  const asked: string[] = [];
  await page.route('**/api/import/**', async (route) => {
    const url = new URL(route.request().url());
    asked.push(`${route.request().method()} ${url.pathname}`);
    const found = { result: 'found', tmdbId: 1, title: TITLE, year: 2020, tvmazeId: null };
    await route.fulfill({
      json: { titles: [{ ref: url.searchParams.get('title'), ...found, tracked: false }] },
    });
  });
  await page.goto('/import/myanimelist');
  const link = page.getByRole('link', { name: 'myanimelist.net/panel.php?go=export' });
  await expect(link).toHaveAttribute('href', 'https://myanimelist.net/panel.php?go=export');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  const table = page.waitForResponse(/\/assets\/animeTmdb-.*\.json$/);
  await page.getByLabel(/Lista de anime exportada/).setInputFiles({
    name: 'animelist.xml.gz',
    mimeType: 'application/gzip',
    buffer: gzipSync(EXPORT),
  });
  expect((await table).status()).toBe(200);
  await expect(page.getByRole('heading', { name: '1 título por confirmar' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: TITLE })).not.toBeChecked();
  expect(asked).toEqual(['GET /api/import/search']);
});
