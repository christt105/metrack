import { expect, test as base, type Page, type Route } from '@playwright/test';
import { OWNER_NAME } from '../fixtures.js';

export async function signIn(page: Page, name = OWNER_NAME): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Biblioteca', exact: true })).toBeVisible();
}

export const test = base.extend<{ localNetwork: void }>({
  localNetwork: [
    async ({ page, context, baseURL }, use) => {
      if (!baseURL) throw new Error('Missing base URL for the smoke test server');
      const violations = new Set<string>();
      const isLocal = (url: string) => new URL(url).origin === baseURL;
      const blockExternal = async (route: Route) => {
        const url = route.request().url();
        if (isLocal(url)) await route.continue();
        else {
          violations.add(url);
          await route.abort('blockedbyclient');
        }
      };
      context.on('request', (request) => {
        if (!isLocal(request.url())) violations.add(request.url());
      });
      await context.route(/^https?:/i, blockExternal);
      await page.route(/^https?:/i, blockExternal);
      await use();
      expect([...violations], 'External browser requests').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
