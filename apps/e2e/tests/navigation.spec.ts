import type { Page } from '@playwright/test';
import { FOLLOWED_SERIES, NEXT_EPISODE, PUBLIC_HANDLE } from '../fixtures.js';
import { expect, signIn, test } from './test.js';

test('finds a followed series and opens it from Siguiendo', async ({ page }) => {
  await signIn(page);
  await page.getByRole('link', { name: 'Siguiendo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Siguiendo' })).toBeVisible();
  await page.getByRole('button', { name: 'Todo lo seguido' }).click();
  await page.getByRole('link', { name: FOLLOWED_SERIES }).click();
  await expect(page.getByRole('heading', { name: FOLLOWED_SERIES, exact: true })).toBeVisible();
});

test('shows the next unwatched episode and opens its season', async ({ page }) => {
  await signIn(page);
  await page.getByRole('link', { name: 'Siguiente', exact: true }).click();
  await page.getByRole('heading', { name: /^Paradas \(1\)$/ }).click();
  const season = page.getByRole('link', { name: `Abrir la temporada de ${FOLLOWED_SERIES}` });
  await expect(season).toContainText(NEXT_EPISODE);
  await season.click();
  await expect(page.getByRole('heading', { name: 'Temporada 1', exact: true })).toBeVisible();
});

async function openServerSettings(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Ajustes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir tu página pública' })).toHaveAttribute(
    'href',
    `/u/${PUBLIC_HANDLE}/`,
  );
  await page.getByRole('link', { name: 'Servidor', exact: true }).click();
}

test('shows the local backup list in Ajustes', { tag: '@home' }, async ({ page }) => {
  await signIn(page);
  await openServerSettings(page);
  await expect(page.getByRole('heading', { name: 'Copias de seguridad' })).toBeVisible();
  await expect(page.getByText('Aún no hay copias.')).toBeVisible();
});

test('shows the server settings supported by the Worker', { tag: '@worker' }, async ({ page }) => {
  await signIn(page);
  const errors: string[] = [];
  const backupRequests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/backups') backupRequests.push(request.url());
  });

  const healthRequest = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/health',
  );
  await openServerSettings(page);
  const health = await healthRequest;
  expect(health.ok()).toBe(true);
  expect(await health.json()).toMatchObject({ features: { backups: false } });

  await expect(page.getByRole('heading', { name: 'Almacén de imágenes' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Eliminar imágenes sin usar' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Copias de seguridad' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Hacer copia ahora' })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(backupRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('starts Google sign-in with a full page navigation', { tag: '@worker' }, async ({ page }) => {
  const startPath = '/api/auth/google/start';
  await page.route(`**${startPath}`, async (route) => {
    const redirect = await route.fetch({ maxRedirects: 0 });
    expect(redirect.status()).toBe(302);
    expect(redirect.headers().location).toMatch(/^https:\/\/accounts\.google\.com\//);
    await route.fulfill({
      contentType: 'text/html',
      body: '<title>Google sign-in intercepted</title>',
    });
  });

  await page.goto('/login');
  const [request] = await Promise.all([
    page.waitForRequest(`**${startPath}`),
    page.getByRole('link', { name: 'Iniciar sesión con Google' }).click(),
  ]);
  expect(request.isNavigationRequest()).toBe(true);
  expect(request.resourceType()).toBe('document');
  await expect(page).toHaveURL(new RegExp(`${startPath}$`));
});
