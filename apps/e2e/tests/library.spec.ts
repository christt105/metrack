import type { Page } from '@playwright/test';
import { EDIT_MOVIE, GAME, OWNER_NAME, PUBLIC_MOVIE, writeUser } from '../fixtures.js';
import { expect, signIn, test } from './test.js';

function libraryLink(page: Page, title: string) {
  return page.getByRole('link', { name: new RegExp(title) });
}

test('signs in, signs out and protects the library on a new visit', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/');
  await expect(page.getByRole('button', { name: OWNER_NAME, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Biblioteca', exact: true })).toHaveCount(0);
});

test('filters the library and opens a matching movie', async ({ page }) => {
  await signIn(page);
  await expect(libraryLink(page, GAME)).toBeVisible();
  await page.getByRole('button', { name: 'Películas', exact: true }).click();
  await expect(libraryLink(page, GAME)).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Buscar títulos' }).fill('lluvia');
  await expect(libraryLink(page, EDIT_MOVIE)).toHaveCount(0);
  await libraryLink(page, PUBLIC_MOVIE).click();
  await expect(page.getByRole('heading', { name: PUBLIC_MOVIE, exact: true })).toBeVisible();
});

test('saves tracking edits and sees them on returning from the library', async ({ page }, info) => {
  await signIn(page, writeUser(info.project.name, info.retry));
  await libraryLink(page, EDIT_MOVIE).click();
  await page.getByRole('link', { name: 'Editar detalles' }).click();
  const save = page.getByRole('button', { name: 'Guardar', exact: true });
  await expect(save).toBeDisabled();
  await page.getByRole('combobox', { name: 'Estado' }).selectOption({ label: 'Completado' });
  await page.getByRole('radio', { name: 'Increíble', exact: true }).click();
  const review = 'Una historia que merece una segunda visita.';
  await page.getByRole('textbox', { name: 'Reseña' }).fill(review);
  await expect(page.getByText('3 cambios', { exact: true })).toBeVisible();
  await save.click();
  await page
    .getByRole('dialog', { name: '¿Cuándo lo terminaste?' })
    .getByRole('button', { name: 'Dejar sin fecha' })
    .click();
  await expect(page.getByRole('heading', { name: EDIT_MOVIE, exact: true })).toBeVisible();
  await expect(page.getByText(review, { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Biblioteca', exact: true }).click();
  const updated = libraryLink(page, EDIT_MOVIE);
  await expect(updated).toContainText('Completado');
  await updated.click();
  await expect(page.getByText(review, { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Editar detalles' }).click();
  await expect(page.getByRole('radio', { name: 'Increíble', exact: true })).toBeChecked();
  await expect(page.getByRole('combobox', { name: 'Final' })).toHaveValue('');
});

test('searches the fake provider and adds its result to the library', async ({ page }, info) => {
  await signIn(page, writeUser(info.project.name, info.retry));
  await page.getByRole('link', { name: 'Añadir título', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Título', exact: true }).fill('faro');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const result = page.getByRole('article').filter({ hasText: 'El faro de papel' });
  await result.getByRole('button', { name: 'Visto', exact: true }).click();
  const question = page.getByRole('dialog', { name: '¿Cuándo lo terminaste?' });
  await question.getByRole('button', { name: 'Marcar como completado' }).click();
  await result.getByRole('link', { name: /^Añadido/ }).click();
  await expect(page.getByRole('heading', { name: 'El faro de papel' })).toBeVisible();
  await expect(page.getByText('Completado').first()).toBeVisible();
  await expect(page.getByText('Una guardafaros investiga una señal en la costa.')).toBeVisible();
  await page.getByRole('link', { name: 'Biblioteca', exact: true }).click();
  await expect(libraryLink(page, 'El faro de papel')).toBeVisible();
});

test('records time on a game by day and with no date, and finds it from the edit form', async ({
  page,
}, info) => {
  await signIn(page, writeUser(info.project.name, info.retry));
  await libraryLink(page, GAME).click();
  await page.locator('[data-test="quick-time"]').click();
  await page.getByRole('textbox', { name: /^Tiempo \(/ }).fill('1h 30m');
  await page
    .locator('[data-test="time-entry-form"]')
    .getByRole('button', { name: 'Añadir tiempo', exact: true })
    .click();
  await expect(page.locator('[data-test="time-total"]')).toHaveText('Total 1 h 30 min');
  await expect(page.locator('[data-test="time-entry"]')).toHaveCount(1);
  await page.locator('[data-test="time-undated-edit"]').click();
  await page.getByRole('textbox', { name: /^Tiempo sin fecha/ }).fill('2h');
  await page.locator('[data-test="time-undated-save"]').click();
  await expect(page.locator('[data-test="time-total"]')).toHaveText('Total 3 h 30 min');
  await expect(page.locator('[data-test="time-undated"]')).toContainText('2 h');
  await page.getByRole('link', { name: 'Editar detalles' }).click();
  await expect(page.getByRole('textbox', { name: 'Horas dedicadas' })).toHaveCount(0);
  await page.locator('[data-test="time-link"]').click();
  await expect(page.locator('[data-test="time-spent"]')).toBeInViewport();
});
