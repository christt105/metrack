import { ORDERED_REVIEW, ORDERED_SERIES, writeUser } from '../fixtures.js';
import { expect, signIn, test } from './test.js';

test('switches the season order from the series page and back, keeping what was written', async ({
  page,
}, info) => {
  await signIn(page, writeUser(info.project.name, info.retry));
  await page.getByRole('link', { name: new RegExp(ORDERED_SERIES) }).click();
  await expect(page.getByRole('heading', { name: ORDERED_SERIES, exact: true })).toBeVisible();
  await expect(page.getByText('Arco del faro')).toHaveCount(0);

  await page.getByText('Orden de temporadas', { exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Orden' })
    .selectOption({ label: 'Arcos del bosque (Producción, 2 temporadas, 24 episodios)' });
  await page.getByRole('button', { name: 'Aplicar orden' }).click();

  await expect(page.getByText('Arco del faro')).toBeVisible();
  await expect(page.getByText('Arco del bosque', { exact: true })).toBeVisible();
  const notice = page.getByText('Tienes 1 nota y 1 reseña en las temporadas normales.');
  await expect(notice).toBeVisible();

  await page.getByRole('button', { name: 'Cambiar a ese orden' }).click();
  await expect(page.getByText('Arco del faro')).toHaveCount(0);
  await expect(notice).toHaveCount(0);
  await page.getByRole('link', { name: /Temporada 1/ }).click();
  await expect(page.getByText(ORDERED_REVIEW, { exact: true })).toBeVisible();
});
