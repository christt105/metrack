import { communityDay } from '@metrack/domain';
import {
  FRIEND_SERIES,
  OWNER_NAME,
  PUBLIC_HANDLE,
  PUBLIC_MOVIE,
  communityViewer,
  friendViewer,
} from '../fixtures.js';
import { expect, signIn, test } from './test.js';

test.use({ serviceWorkers: 'allow' });

test('follows a public profile and opens its grouped activity from Community', async ({
  page,
  browser,
  baseURL,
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
  const bell = page.getByRole('button', { name: `Avisarme de la actividad de ${OWNER_NAME}` });
  await expect(bell).toHaveAttribute('aria-pressed', 'true');
  await bell.click();
  await expect(bell).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(bell).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('link', { name: 'Abrir página pública' })).toHaveAttribute(
    'href',
    `/u/${PUBLIC_HANDLE}/`,
  );

  await mainNav.getByRole('link', { name: 'Comunidad' }).click();
  const entry = page.getByRole('link', { name: new RegExp(`vio ${title} y la reseñó`) });
  await expect(entry).toHaveCount(1);
  await expect(entry).toBeInViewport();
  await entry.click();
  await expect(page).toHaveURL(new RegExp(`/people/${PUBLIC_HANDLE}/movies/${id}$`));
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('Muy buena.', { exact: true })).toBeVisible();

  const publicMovie = `/u/${PUBLIC_HANDLE}/movie/${id}`;
  const etag = (await page.request.get(publicMovie)).headers()['etag'];
  const comment = 'Me la apunto <b>ya</b>\n**Gracias** https://example.com/dune';
  await page.getByLabel('Escribe un comentario').fill(comment);
  await page.getByRole('button', { name: 'Comentar', exact: true }).click();
  await expect(page.getByText('Me la apunto <b>ya</b>')).toBeVisible();
  await page.getByRole('button', { name: 'Me encanta' }).click();
  await expect(page.getByRole('button', { name: 'Me encanta' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect((await page.request.get(publicMovie)).headers()['etag']).toBe(etag);

  const newName = `Nombre nuevo ${info.project.name} ${info.retry + 1}`;
  await page.goto('/settings');
  await page.locator('[data-test="name"]').getByLabel('Nombre').fill(newName);
  await page.getByRole('button', { name: 'Guardar nombre' }).click();
  await expect(page.getByText('Nombre guardado.')).toBeVisible();
  await page.goto(`/people/${PUBLIC_HANDLE}/movies/${id}`);
  await expect(page.locator('.comment')).toContainText(newName);

  const visitor = await browser.newContext({ baseURL });
  const visited = await visitor.newPage();
  const foreign: string[] = [];
  visited.on('request', (request) => {
    if (new URL(request.url()).origin !== baseURL) foreign.push(request.url());
  });
  await visited.goto(publicMovie);
  await expect(visited.locator('.comment-body')).toHaveText(
    'Me la apunto <b>ya</b>Gracias https://example.com/dune',
  );
  await expect(visited.locator('.comment-author')).toHaveText(newName);
  await expect(visited.locator('.comment-body strong')).toHaveText('Gracias');
  await expect(visited.locator('.comment-body a')).toHaveAttribute(
    'rel',
    'nofollow ugc noopener noreferrer',
  );
  await expect(visited.locator('[data-reaction="heart"]')).toContainText('1');
  await expect(visited.locator('[data-reaction="fire"]')).toBeHidden();
  await expect(visited.getByRole('link', { name: 'Comentar en metrack' })).toHaveAttribute(
    'href',
    `/people/${PUBLIC_HANDLE}/movies/${id}`,
  );
  expect(foreign).toEqual([]);
  await visitor.close();

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
  await expect(page.getByText('Todavía no hay comentarios.')).toBeVisible();

  await page.goto(`/u/${PUBLIC_HANDLE}/`);
  await page.getByRole('link', { name: 'Seguir en metrack' }).click();
  await expect(page).toHaveURL(new RegExp(`/people/${PUBLIC_HANDLE}$`));
  await page.getByRole('button', { name: 'Dejar de seguir' }).click();
  await expect(page.getByRole('button', { name: 'Seguir', exact: true })).toBeVisible();
});

test('shows how far a followed person is in a series and in a movie', async ({ page }, info) => {
  await signIn(page, friendViewer(info.project.name, info.retry));
  const open = async (title: string) => {
    await page.goto('/');
    await page.getByRole('link', { name: new RegExp(title) }).click();
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  };
  const friends = page.getByRole('region', { name: 'Amigos' });

  const answered = page.waitForResponse(/\/api\/community\/titles\/series\/\d+\/friends$/);
  await open(FRIEND_SERIES);
  expect(await (await answered).json()).toEqual([]);
  await expect(friends).toHaveCount(0);

  await page.goto(`/people/${PUBLIC_HANDLE}`);
  const watching = page.getByRole('region', { name: 'Viendo ahora' });
  await expect(watching.getByRole('link', { name: new RegExp(FRIEND_SERIES) })).toContainText(
    'va por el 1x02',
  );
  await page.getByRole('button', { name: 'Seguir', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dejar de seguir' })).toBeVisible();

  await open(PUBLIC_MOVIE);
  await expect(friends.getByRole('link')).toContainText(`${OWNER_NAME} la vio`);

  await open(FRIEND_SERIES);
  await expect(friends.getByRole('link')).toContainText(`${OWNER_NAME} va por el 1x02`);
  await friends.getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`/people/${PUBLIC_HANDLE}/series/\\d+$`));
  await expect(page.getByRole('heading', { name: FRIEND_SERIES })).toBeVisible();
});
