import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { MediaPage, SeriesDetail } from '@metrack/domain';
import {
  EPISODE_ROWS_SERIES,
  EPISODE_ROWS_USER,
  FOLLOWED_SERIES,
  GAME,
  PUBLIC_MOVIE,
} from '../fixtures.js';
import { expect, signIn, test } from './test.js';

async function expectNoViolations(page: Page, screen: string): Promise<void> {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  await page.waitForLoadState('networkidle');
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect
    .soft(
      violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target.join(' ')) })),
      screen,
    )
    .toEqual([]);
}

async function visit(page: Page, path: string, heading: string): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  await expectNoViolations(page, path);
}

test('has no accessibility violations on the main screens', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'One viewport is enough for the axe rules');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signIn(page);
  await expectNoViolations(page, '/');

  const { items } = (await (await page.request.get('/api/media?limit=100')).json()) as MediaPage;
  const idOf = (title: string) => items.find((item) => item.title === title)!.id;
  const seriesId = idOf(FOLLOWED_SERIES);
  const series = (await (await page.request.get(`/api/series/${seriesId}`)).json()) as SeriesDetail;

  await visit(page, `/movies/${idOf(PUBLIC_MOVIE)}`, PUBLIC_MOVIE);
  await visit(page, `/series/${seriesId}`, FOLLOWED_SERIES);
  await visit(page, `/seasons/${series.seasons[0]!.id}`, 'Temporada 1');
  await visit(page, `/games/${idOf(GAME)}`, GAME);

  await visit(page, '/watchlist', 'Siguiendo');
  for (const tab of ['Todo lo seguido', 'Calendario', 'Próximos']) {
    await page.getByRole('button', { name: tab, exact: true }).click();
    await expectNoViolations(page, `/watchlist ${tab}`);
  }

  await page.goto('/search');
  await page.getByRole('searchbox', { name: 'Título', exact: true }).fill('faro');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByRole('article').first()).toBeVisible();
  await expectNoViolations(page, '/search');

  await visit(page, '/settings', 'Ajustes');

  await page.context().clearCookies();
  await signIn(page, EPISODE_ROWS_USER);
  await page
    .getByRole('link', { name: new RegExp(EPISODE_ROWS_SERIES) })
    .first()
    .click();
  await page.getByRole('link', { name: /Temporada 1/ }).click();
  await expect(page.getByText('Omitido', { exact: true })).toBeVisible();
  await expect(page.getByText(/Aún no emitido/)).toBeVisible();
  await expectNoViolations(page, 'skipped and unaired episode rows');
});
