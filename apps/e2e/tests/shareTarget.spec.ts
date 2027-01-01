import { shareViewer } from '../fixtures.js';
import { expectNoViolations } from './expectNoViolations.js';
import { expect, signIn, test } from './test.js';

const MOVIE_LINK = 'https://www.themoviedb.org/movie/123456789-el-faro-de-papel?language=es-ES';

test('keeps a shared link through the sign-in and adds the title with a tap', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/share?text=${encodeURIComponent(`Mira esto ${MOVIE_LINK}`)}`);
  await page
    .getByRole('button', { name: shareViewer(info.project.name, info.retry), exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Compartido con metrack' })).toBeVisible();
  const card = page.getByRole('article').filter({ hasText: 'El faro de papel' });
  await expect(card.locator('[data-test="add-planned"]')).toBeVisible();
  await expectNoViolations(page, '/share resolved');
  await card.locator('[data-test="add-planned"]').click();
  await card.locator('[data-test="added"]').click();
  await expect(page.getByRole('heading', { name: 'El faro de papel' })).toBeVisible();

  await page.goto(`/share?url=${encodeURIComponent(MOVIE_LINK)}`);
  await expect(page).toHaveURL(/\/movies\/\d+$/);
});

test('falls back to a search the user can use', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signIn(page);
  const film = encodeURIComponent('https://letterboxd.com/film/el-faro-de-papel-2020/');
  await page.goto(`/share?url=${film}`);
  await expect(page.locator('[data-test="search-notice"]')).toBeVisible();
  await expect(page.getByRole('article').filter({ hasText: 'El faro de papel' })).toBeVisible();
  await expectNoViolations(page, '/share search');

  await page.goto('/share?title=faro&url=https%3A%2F%2Fexample.com%2Fpelicula');
  await expect(page.locator('[data-test="search-notice"]')).toHaveText(/No reconozco ese enlace/);
  await expect(page.getByRole('searchbox', { name: 'Título', exact: true })).toHaveValue('faro');
  await expectNoViolations(page, '/share unrecognized');
});

test('serves the share target, the shortcuts and their icons', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.share_target.action).toBe('/share');
  for (const shortcut of manifest.shortcuts) {
    const icon = await request.get(shortcut.icons[0].src);
    expect(icon.headers()['content-type']).toContain('image/png');
  }
  const share = await request.get('/share?text=hola');
  expect(share.headers()['content-type']).toContain('text/html');
});
