import { EDIT_MOVIE, writeUser } from '../fixtures.js';
import { mockImageCandidates } from './imagePicker.js';
import { expect, signIn, test } from './test.js';

test('groups the cover candidates by provider and filters them by language', async ({
  page,
}, info) => {
  await mockImageCandidates(page);
  await signIn(page, writeUser(info.project.name, info.retry));
  await page.getByRole('link', { name: new RegExp(EDIT_MOVIE) }).click();
  await page.getByRole('heading', { name: 'Imágenes', exact: true }).click();
  await page.getByRole('button', { name: 'Cambiar' }).first().click();

  const tmdb = page.locator('[data-test="provider-tmdb"]');
  const tvdb = page.locator('[data-test="provider-tvdb"]');
  await expect(tmdb.getByRole('heading', { name: /TMDB/ })).toBeVisible();
  await expect(tmdb.locator('[data-test="provider-count"]')).toHaveText('3');
  await expect(tvdb.locator('[data-test="provider-count"]')).toHaveText('1');
  await expect(page.locator('[data-test="provider-steamgriddb"]')).toContainText(
    'SteamGridDB: HTTP 503',
  );

  const shared = page.locator('[data-test="provider-metrack"]');
  await expect(shared.getByRole('heading', { name: /De otros usuarios/ })).toBeVisible();
  await expect(shared.locator('[data-test="provider-count"]')).toHaveText('1');

  await page.locator('[data-test="language-all"]').click();
  await expect(tmdb.locator('[data-test="provider-count"]')).toHaveText('5');
  await expect(tvdb.locator('[data-test="provider-count"]')).toHaveText('3');
});
