import type { Page } from '@playwright/test';
import { PUBLIC_HANDLE } from '../fixtures.js';
import { expect, signIn, test } from './test.js';

const STORED_IMAGE = /!\[\]\(\/api\/images\/[0-9a-f]{64}\)/g;

async function pasteScreenshots(page: Page, colors: string[]): Promise<void> {
  await page.locator('#review-text').evaluate(async (field, fills) => {
    const transfer = new DataTransfer();
    for (const [index, fill] of fills.entries()) {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 360;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No 2D canvas');
      context.fillStyle = fill;
      context.fillRect(0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Could not draw the screenshot');
      transfer.items.add(new File([blob], `screenshot-${index}.png`, { type: 'image/png' }));
    }
    field.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
    );
  }, colors);
}

test('pastes two screenshots into a review, previews them and publishes them', async ({
  page,
  baseURL,
}, info) => {
  await signIn(page);
  const title = `Reseña con capturas ${info.project.name} ${info.retry + 1}`;
  const created = await page.request.post('/api/movies', {
    data: { title, status: 'completed', startedAt: '2024-06-01', finishedAt: '2024-06-01' },
  });
  expect(created.ok()).toBe(true);
  const { id } = (await created.json()) as { id: number };

  await page.goto(`/movies/${id}`);
  await page.getByRole('button', { name: 'Añadir reseña', exact: true }).click();
  const field = page.locator('#review-text');
  await field.fill('Dos capturas del final.');
  await pasteScreenshots(page, ['#9fc7b8', '#dcb86d']);

  await expect
    .poll(async () => (await field.inputValue()).match(STORED_IMAGE)?.length ?? 0)
    .toBe(2);
  await expect(field).not.toHaveValue(/upload:/);
  await expect(page.locator('[data-test="upload"]')).toHaveCount(0);

  const preview = page.locator('[data-test="review-preview"]');
  if (!(await preview.isVisible()))
    await page.getByRole('button', { name: 'Vista previa' }).click();
  await expect(preview.locator('img')).toHaveCount(2);
  await expect(preview.getByText('Dos capturas del final.')).toBeVisible();

  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  const quote = page.locator('blockquote.review');
  await expect(quote.locator('img')).toHaveCount(2);

  await page.goto(`/u/${PUBLIC_HANDLE}/movie/${id}`);
  const images = page.locator(`img[src^="/u/${PUBLIC_HANDLE}/images/"]`);
  await expect(images).toHaveCount(2);
  await expect
    .poll(() =>
      images.evaluateAll((all) =>
        all.every((image) => (image as HTMLImageElement).naturalWidth > 0),
      ),
    )
    .toBe(true);

  const feed = await (await page.request.get(`/u/${PUBLIC_HANDLE}/feed.xml`)).text();
  const absolute = `${baseURL}/u/${PUBLIC_HANDLE}/images/`;
  expect(feed.split(absolute).length - 1).toBeGreaterThanOrEqual(2);
});
