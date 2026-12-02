import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  buildLibrary,
  publishedImageHashes,
  renderAbout,
  renderCollage,
  renderDetail,
  renderHome,
  renderIndex,
  renderStats,
  siteAsset,
  assetPath,
  siteAssetVersion,
} from '../src/index.js';
import { HASH_A, HASH_B, NO_PROFILE, game, input, movie, season, series } from './support.js';

const library = buildLibrary(
  input({
    movies: [
      movie({
        id: 1,
        title: 'Dune',
        status: 'completed',
        finishedAt: '2025-03-05',
        rewatches: [{ startedAt: null, finishedAt: '2026-06-01' }],
        rating: 7,
        tags: ['cine'],
        banner: 'https://image.tmdb.org/t/p/original/banner.jpg',
        cover: 'https://image.tmdb.org/t/p/original/dune.jpg',
      }),
      movie({
        id: 2,
        title: 'Secreta',
        status: 'completed',
        finishedAt: '2026-04-01',
        pendingReview: true,
        rating: 1,
      }),
      movie({ id: 3, title: 'Alien', status: 'completed', finishedAt: '2026-02-01', rating: 5 }),
    ],
    series: [series({ id: 1, title: 'Lupin' })],
    seasons: [
      season({
        id: 1,
        seriesId: 1,
        number: 1,
        status: 'completed',
        finishedAt: '2026-01-10',
        banner: 'https://image.tmdb.org/t/p/original/s1.jpg',
      }),
      season({
        id: 2,
        seriesId: 1,
        number: 2,
        status: 'completed',
        finishedAt: '2026-01-11',
        pendingReview: true,
      }),
    ],
    videogames: [
      game({
        id: 1,
        title: 'Celeste',
        status: 'completed',
        finishedAt: '2026-05-05',
        rating: 6,
        platforms: ['PC', 'Switch'],
      }),
    ],
  }),
);

describe('renderIndex', () => {
  const items = JSON.parse(renderIndex(library)) as {
    title: string;
    type: string;
    date: string | null;
    image: string;
    banner: string | null;
  }[];

  it('orders the items by finish date, newest first, undated last', () => {
    expect(items.map((item) => item.title)).toEqual([
      'Celeste',
      'Alien',
      'Lupin - Temporada 1',
      'Dune',
      'Lupin',
    ]);
  });

  it('lists the shown entries with the theme type names and never a pending one', () => {
    expect(items.map((item) => item.title).sort()).toEqual([
      'Alien',
      'Celeste',
      'Dune',
      'Lupin',
      'Lupin - Temporada 1',
    ]);
    expect(items.find((item) => item.title === 'Lupin')?.type).toBe('tv');
    expect(items.find((item) => item.title === 'Dune')?.banner).toContain('/t/p/w1280/banner.jpg');
    expect(items.find((item) => item.title === 'Alien')?.image).toBe(
      assetPath('default-poster.svg'),
    );
  });
});

describe('renderStats', () => {
  const html = renderStats(library);

  it('counts the shown items and completions, rewatches included', () => {
    expect(html).toContain(
      '<span class="stat-number">5</span><span class="stat-label">Total</span>',
    );
    expect(html).toContain(
      '<span class="stat-number">5</span><span class="stat-label">Completados</span>',
    );
    expect(html).toContain('<option value="2026">2026</option>');
    expect(html).toContain('data-stats-year="2025" hidden');
    expect(html).toContain('id="stats-year-select"');
    expect(html).not.toContain('style=');
  });

  it('leaves out pending items', () => {
    expect(html).not.toContain('Secreta');
    expect(html).toContain('<span class="stat-number">6,3<span class="stat-max">/ 7</span>');
  });

  it('adds the platform and cinema sections', () => {
    expect(html).toContain('Plataformas de juego');
    expect(html).toContain('Cine vs. Streaming');
    expect(html).toContain('<svg class="donut"');
    expect(html).toContain('stroke-dasharray=');
  });
});

describe('renderCollage', () => {
  it('carries the controls and points the script at the library index', () => {
    const html = renderCollage(library);
    expect(html).toContain('id="collage-grid"');
    expect(html).toContain('id="collage-download"');
    expect(html).toContain('"index":"/u/ana/index.json"');
    expect(html).not.toContain('html2canvas');
  });
});

describe('renderAbout', () => {
  it('is missing until the user writes the text', () => {
    expect(renderAbout(library)).toBeNull();
  });

  it('renders the Markdown and lights the menu entry', () => {
    const about = buildLibrary(
      input({ profile: { ...NO_PROFILE, about: '## Hola\n\nUn **texto**.' } }),
    );
    const html = renderAbout(about) as string;
    expect(html).toContain('<h2>Hola</h2>');
    expect(html).toContain('<strong>texto</strong>');
    expect(html).toContain(
      '<a class="site-nav-link" href="/u/ana/about/" aria-current="page">Acerca de</a>',
    );
  });
});

describe('comments', () => {
  it('are off unless giscus is set up', () => {
    expect(renderDetail(library, 'movie', 1)).not.toContain('giscus');
  });

  it('use the giscus values of the user on item pages', () => {
    const withComments = buildLibrary(
      input({
        movies: [movie({ id: 1, title: 'Dune' })],
        profile: {
          ...NO_PROFILE,
          giscus: {
            repo: 'ana/site',
            repoId: 'R_1',
            category: 'Announcements',
            categoryId: 'DIC_1',
          },
        },
      }),
    );
    const html = renderDetail(withComments, 'movie', 1) as string;
    expect(html).toContain('<script src="https://giscus.app/client.js"');
    expect(html).toContain('data-repo="ana/site"');
    expect(html).toContain('data-category-id="DIC_1"');
    expect(html).toContain('data-mapping="pathname"');
  });
});

describe('publishedImageHashes', () => {
  it('includes the avatar and images embedded in the about text', () => {
    const shown = buildLibrary(
      input({
        profile: {
          ...NO_PROFILE,
          avatar: `/api/images/${HASH_A}`,
          about: `![x](/api/images/${HASH_B})`,
        },
      }),
    );
    expect([...publishedImageHashes(shown)].sort()).toEqual([HASH_A, HASH_B]);
  });
});

describe('siteAsset', () => {
  it('serves the site files and nothing else', () => {
    expect(siteAsset('site.css')?.contentType).toContain('text/css');
    expect(siteAsset('site.js')?.contentType).toContain('javascript');
    expect(siteAsset('fonts/host-grotesk-latin.woff2')?.body).toBeInstanceOf(Uint8Array);
    expect(siteAsset('fonts/host-grotesk-latin-ext.woff2')?.body).toBeInstanceOf(Uint8Array);
    expect(siteAsset('favicon.svg')?.contentType).toBe('image/svg+xml');
    expect(siteAsset('theme.css')).toBeUndefined();
    expect(siteAsset('default-poster.svg')?.contentType).toBe('image/svg+xml');
    expect(siteAsset('default-poster.webp')).toBeUndefined();
    expect(siteAsset('../secret')).toBeUndefined();
    expect(siteAsset('nope.js')).toBeUndefined();
  });
});

describe('season titles', () => {
  const lib = buildLibrary(
    input({
      series: [series({ id: 1, title: 'Jujutsu Kaisen' }), series({ id: 2, title: 'Fallout' })],
      seasons: [
        season({
          id: 1,
          seriesId: 1,
          number: 3,
          title: 'Temporada 3: Parte 4',
          status: 'completed',
          finishedAt: '2026-05-22',
        }),
        season({
          id: 2,
          seriesId: 2,
          number: 2,
          title: 'Fallout - Temporada 2',
          status: 'completed',
          finishedAt: '2026-05-18',
        }),
        season({
          id: 3,
          seriesId: 2,
          number: 1,
          title: null,
          status: 'completed',
          finishedAt: '2024-05-18',
        }),
      ],
    }),
  );

  it('prefixes the series title unless the season names it already, on cards, index and item page', () => {
    const titles = lib.seasons.map((entry) => entry.title).sort();
    expect(titles).toEqual([
      'Fallout - Temporada 1',
      'Fallout - Temporada 2',
      'Jujutsu Kaisen - Temporada 3: Parte 4',
    ]);
    expect(renderHome(lib)).toContain('Jujutsu Kaisen - Temporada 3: Parte 4');
    expect(renderIndex(lib)).toContain('Jujutsu Kaisen - Temporada 3: Parte 4');
    expect(renderDetail(lib, 'season', 1)).toContain(
      '<title>Jujutsu Kaisen - Temporada 3: Parte 4 |',
    );
  });
});

describe('site assets', () => {
  it('load from the site itself, with one stylesheet and one script', () => {
    for (const html of [renderHome(library), renderCollage(library), renderStats(library)]) {
      expect(html).not.toMatch(/cdnjs|unpkg|fontawesome|fa-solid/);
      expect(html.match(/rel="stylesheet"/g)).toHaveLength(1);
      expect(html.match(/<script src=/g)).toHaveLength(1);
    }
  });

  it('paint each rating level with its colour from a class', () => {
    const css = String(siteAsset('site.css')?.body);
    expect(css).toContain('.rating-7 { --rating: #a855f7; }');
    expect(css).toContain('.rating-1 { --rating: #b91c1c; }');
    expect(css).toMatch(/src: url\('fonts\/host-grotesk-latin\.woff2\?v=[0-9a-f]{10}'\)/);
  });

  it('credits TMDB in the footer with the vendored logo', () => {
    const html = renderHome(library);
    expect(html).toContain(
      'This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.',
    );
    expect(html).toContain('<a href="https://www.themoviedb.org"');
    expect(html).toContain(`src="${assetPath('tmdb-logo.svg')}"`);
    expect(siteAsset('tmdb-logo.svg')?.contentType).toBe('image/svg+xml');
    expect(String(siteAsset('tmdb-logo.svg')?.body)).toContain('<svg');
  });

  it('links the footer name to the repository', () => {
    expect(renderHome(library)).toContain(
      '<a href="https://github.com/christt105/metrack" target="_blank" rel="noopener noreferrer">metrack</a>',
    );
  });
});

describe('asset versions', () => {
  const hashOf = (source: string | Uint8Array): string =>
    createHash('sha256').update(source).digest('hex').slice(0, 10);

  it('give every shared file the version of what is served', () => {
    for (const name of ['site.css', 'site.js']) {
      expect(siteAssetVersion(name)).toBe(hashOf(String(siteAsset(name)?.body)));
    }
  });

  it('make every reference to a shared file carry the version', () => {
    const pages = [renderHome(library), renderCollage(library), renderStats(library)].join('\n');
    const css = String(siteAsset('site.css')?.body);
    const references = [
      ...pages.matchAll(/\/u\/assets\/[^"'\s)]+/g),
      ...css.matchAll(/url\('([^']+)'\)/g),
    ];
    expect(references.length).toBeGreaterThan(0);
    for (const [reference] of references) expect(reference).toMatch(/\?v=[0-9a-f]{10}/);
    expect(css).toContain(
      `fonts/host-grotesk-latin.woff2?v=${siteAssetVersion('fonts/host-grotesk-latin.woff2')}`,
    );
  });

  it('refuse a link to a file that does not exist', () => {
    expect(() => assetPath('missing.css')).toThrow();
    expect(siteAssetVersion('missing.css')).toBeUndefined();
  });
});
