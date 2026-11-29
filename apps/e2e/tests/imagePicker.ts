import type { Page } from '@playwright/test';

function thumb(label: string, color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="${color}"/><text x="100" y="150" font-size="28" text-anchor="middle" fill="white">${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function candidate(provider: string, n: number, language: string | null, color: string) {
  return {
    provider,
    url: `https://images.test/${provider}/${n}.jpg`,
    thumbUrl: thumb(`${provider} ${n}`, color),
    width: 680,
    height: 1000,
    score: null,
    language,
  };
}

/** Answers the cover candidate listing with several providers and languages and one failed provider. */
export async function mockImageCandidates(page: Page): Promise<void> {
  await page.route('**/api/movies/*/images/cover', async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({
      json: {
        candidates: [
          candidate('tmdb', 1, 'es', '#c0392b'),
          candidate('tmdb', 2, 'es', '#d35400'),
          candidate('tmdb', 3, 'en', '#8e44ad'),
          candidate('tmdb', 4, null, '#2c3e50'),
          candidate('tmdb', 5, 'ja', '#16a085'),
          candidate('tvdb', 1, 'es', '#27ae60'),
          candidate('tvdb', 2, 'en', '#2980b9'),
          candidate('tvdb', 3, 'ja', '#7f8c8d'),
          candidate('metrack', 1, null, '#f39c12'),
        ],
        failures: [{ provider: 'steamgriddb', error: 'HTTP 503' }],
      },
    });
  });
}
