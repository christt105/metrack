import { EDIT_MOVIE, PUBLIC_HANDLE, PUBLIC_MOVIE, writeUser } from '../fixtures.js';
import { expect, signIn, test } from './test.js';

test('links a movie to its public page while the page is on', async ({ page, context }) => {
  await signIn(page);
  await page.getByRole('link', { name: new RegExp(PUBLIC_MOVIE) }).click();
  await expect(page.getByRole('heading', { name: PUBLIC_MOVIE, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Compartir', exact: true })).toBeVisible();
  const open = page.getByRole('link', { name: 'Página pública', exact: true });
  await expect(open).toHaveAttribute(
    'href',
    new RegExp(`^https?://[^/]+/u/${PUBLIC_HANDLE}/movie/\\d+$`),
  );
  await expect(open).toHaveAttribute('target', '_blank');
  const [publicPage] = await Promise.all([context.waitForEvent('page'), open.click()]);
  await expect(publicPage.getByRole('heading', { name: PUBLIC_MOVIE })).toBeVisible();
});

test('offers no public link while the page is off', async ({ page }, info) => {
  await signIn(page, writeUser(info.project.name, info.retry));
  await page.getByRole('link', { name: new RegExp(EDIT_MOVIE) }).click();
  await expect(page.getByRole('heading', { name: EDIT_MOVIE, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Editar detalles' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Compartir', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Página pública', exact: true })).toHaveCount(0);
});
