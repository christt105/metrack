import { FOLLOWED_SERIES, NEXT_EPISODE, PUBLIC_HANDLE } from '../fixtures.js';
import { expect, signIn, test } from './test.js';

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test('finds a followed series and opens it from Siguiendo', async ({ page }) => {
  await page.getByRole('link', { name: 'Siguiendo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Siguiendo' })).toBeVisible();
  await page.getByRole('button', { name: 'Todo lo seguido' }).click();
  await page.getByRole('link', { name: FOLLOWED_SERIES }).click();
  await expect(page.getByRole('heading', { name: FOLLOWED_SERIES, exact: true })).toBeVisible();
});

test('shows the next unwatched episode and opens its season', async ({ page }) => {
  await page.getByRole('link', { name: 'Siguiente', exact: true }).click();
  const season = page.getByRole('link', { name: `Abrir la temporada de ${FOLLOWED_SERIES}` });
  await expect(season).toContainText(NEXT_EPISODE);
  await season.click();
  await expect(page.getByRole('heading', { name: 'Temporada 1', exact: true })).toBeVisible();
});

test('shows the owner profile and local backup list in Ajustes', async ({ page }) => {
  await page.getByRole('link', { name: 'Ajustes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir tu página pública' })).toHaveAttribute(
    'href',
    `/u/${PUBLIC_HANDLE}/`,
  );
  await page.getByRole('link', { name: 'Servidor', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Copias de seguridad' })).toBeVisible();
  await expect(page.getByText('Aún no hay copias.')).toBeVisible();
});
