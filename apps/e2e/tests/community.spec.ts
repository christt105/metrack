import { communityDay } from '@metrack/domain';
import { OWNER_NAME, PUBLIC_HANDLE, communityViewer } from '../fixtures.js';
import { expect, signIn, test } from './test.js';

test.use({ serviceWorkers: 'allow' });

test('follows a public profile and opens its grouped activity from Community', async ({
  page,
}, info) => {
  const title = `Película para Comunidad ${info.project.name} ${info.retry + 1}`;
  await signIn(page);
  const created = await page.request.post('/api/movies', {
    data: { title, status: 'completed', finishedAt: communityDay(new Date().toISOString()) },
  });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: number };
  const reviewed = await page.request.patch(`/api/movies/${id}`, {
    data: { review: 'Muy buena.' },
  });
  expect(reviewed.ok()).toBe(true);
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/login/);
  await signIn(page, communityViewer(info.project.name, info.retry));
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);

  const mainNav = page.getByRole('navigation', { name: 'Principal' });
  await expect(mainNav.getByRole('link').nth(1)).toHaveText('Siguiente');
  await expect(mainNav.getByRole('link').nth(2)).toHaveText('Comunidad');
  if (info.project.name.includes('mobile')) {
    await expect(mainNav.getByRole('link', { name: 'Sin enlazar' })).toBeVisible();
    await expect(
      page.locator('header').getByRole('link', { name: 'Ajustes', exact: true }),
    ).toBeVisible();
  }
  await mainNav.getByRole('link', { name: 'Comunidad' }).click();
  await expect(page.getByText('Tus amigos no ven tu actividad', { exact: false })).toBeVisible();
  await page.getByRole('link', { name: 'Personas', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Personas', exact: true })).toBeVisible();
  await page.getByRole('link', { name: new RegExp(OWNER_NAME) }).click();
  await page.getByRole('button', { name: 'Seguir', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dejar de seguir' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir página pública' })).toHaveAttribute(
    'href',
    `/u/${PUBLIC_HANDLE}/`,
  );

  await mainNav.getByRole('link', { name: 'Comunidad' }).click();
  const entry = page.getByRole('link', { name: new RegExp(`vio ${title} y la reseñó`) });
  await expect(entry).toHaveCount(1);
  await expect(entry).toBeInViewport();
  await entry.click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.goto(`/u/${PUBLIC_HANDLE}/`);
  await page.getByRole('link', { name: 'Seguir en metrack' }).click();
  await expect(page).toHaveURL(new RegExp(`/people/${PUBLIC_HANDLE}$`));
  await page.getByRole('button', { name: 'Dejar de seguir' }).click();
  await expect(page.getByRole('button', { name: 'Seguir', exact: true })).toBeVisible();
});
