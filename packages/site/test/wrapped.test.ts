import { computeWrapped, wrappedCards, wrappedPeriodOf, type WrappedCard } from '@metrack/domain';
import { describe, expect, it } from 'vitest';
import {
  buildLibrary,
  englishMessages,
  publishedImageHashes,
  renderStats,
  renderWrapped,
  wrappedPath,
} from '../src/index.js';
import { HASH_A, input, movie, season, series } from './support.js';
import { HASH_BANNER, HASH_COVER, fullSummary, wrappedItem } from './wrappedFixture.js';

const KINDS: WrappedCard['kind'][] = [
  'intro',
  'time',
  'totals',
  'month',
  'habits',
  'genres',
  'binge',
  'keptUp',
  'best',
  'movies',
  'gameOfYear',
  'gamesPlayed',
  'gameAchievements',
  'gameTaste',
  'books',
  'writing',
  'comparison',
  'thin',
  'closing',
];
const CLASS_OF: Record<WrappedCard['kind'], string> = {
  intro: 'wc-intro',
  time: 'wc-time',
  totals: 'wc-totals',
  month: 'wc-month',
  habits: 'wc-habits',
  genres: 'wc-genres',
  binge: 'wc-binge',
  keptUp: 'wc-kept-up',
  best: 'wc-best',
  movies: 'wc-movies',
  gameOfYear: 'wc-game-of-year',
  gamesPlayed: 'wc-games-played',
  gameAchievements: 'wc-game-achievements',
  gameTaste: 'wc-game-taste',
  books: 'wc-books',
  writing: 'wc-writing',
  comparison: 'wc-comparison',
  thin: 'wc-thin',
  closing: 'wc-closing',
};

const library = buildLibrary(
  input({
    profile: { avatar: null, intro: 'Ana', description: null, about: null },
    movies: [1, 2, 3, 4].map((id) =>
      movie({
        id,
        status: 'completed',
        finishedAt: '2026-03-05',
        cover: `/api/images/${HASH_COVER}`,
        banner: `/api/images/${HASH_BANNER}`,
      }),
    ),
    series: [series({ id: 1, title: 'Marathon Show' })],
    seasons: [season({ id: 7, seriesId: 1, status: 'completed', finishedAt: '2026-02-05' })],
  }),
  englishMessages,
);

const thin = (): ReturnType<typeof fullSummary> => ({ ...fullSummary(), thin: true });

describe('renderWrapped', () => {
  it('renders every kind of card the summary can have', () => {
    const summary = fullSummary();
    const kinds = new Set([...wrappedCards(summary), ...wrappedCards(thin())].map((c) => c.kind));
    expect([...kinds].sort()).toEqual([...KINDS].sort());
    const html =
      renderWrapped(library, summary, 'https://m.example') + renderWrapped(library, thin());
    for (const kind of KINDS) expect(html).toContain(`wc-${CLASS_OF[kind].slice(3)}`);
  });

  it('puts the intro and closing cards outside the masonry flow', () => {
    const html = renderWrapped(library, fullSummary());
    const start = html.indexOf('<div class="wm-flow">');
    const end = html.indexOf('<section class="wc wc-closing');
    expect(html.indexOf('<section class="wc wc-intro')).toBeLessThan(start);
    expect(end).toBeGreaterThan(start);
    expect(html.slice(start, end).endsWith('</div>')).toBe(true);
    expect(html.slice(start, end)).not.toMatch(/wc-(intro|closing)/);
  });

  it('cycles tall, normal and wide heights over the cards with art', () => {
    const html = renderWrapped(library, fullSummary());
    const variants = [...html.matchAll(/wc-has-art (wm-[a-z]+)"/g)].map((m) => m[1]);
    expect(variants.length).toBeGreaterThan(3);
    variants.forEach((variant, i) =>
      expect(variant).toBe(['wm-tall', 'wm-normal', 'wm-wide'][i % 3]),
    );
  });

  it('draws the cards in the order wrappedCards gives them', () => {
    const summary = fullSummary();
    const html = renderWrapped(library, summary);
    const rendered = [
      ...html.matchAll(/<section class="wc wc-([a-z-]+?)(?: wc-has-art(?: wm-[a-z]+)?)?"/g),
    ].map((m) => m[1]);
    expect(rendered).toEqual(wrappedCards(summary).map((card) => CLASS_OF[card.kind].slice(3)));
  });

  it('uses no inline styles and no script of its own', () => {
    const html = renderWrapped(library, fullSummary(), 'https://m.example');
    expect(html).not.toMatch(/\sstyle=/);
    expect(html).not.toMatch(/<script(?![^>]*(?:src=|type="application\/json"))/);
  });

  it('links titles to their public pages only when the library shows them', () => {
    const html = renderWrapped(library, fullSummary());
    expect(html).toContain('href="/u/ana/movie/1"');
    expect(html).not.toContain('/u/ana/movie/40');
  });

  it('writes the excerpt of the longest review', () => {
    expect(renderWrapped(library, fullSummary())).toContain(
      '<blockquote class="wc-excerpt">The start of the longest review…</blockquote>',
    );
  });

  it('says so far in the heading, the share title and the image while the year is running', () => {
    const html = renderWrapped(library, { ...fullSummary(), inProgress: true });
    expect(html).toContain('<h1 class="wc-big word">Ana\'s 2026 so far</h1>');
    expect(html).toContain('"title":"Ana\'s 2026 so far"');
    expect(html).not.toContain('in metrack</h1>');
  });

  it('tells the share title, the totals and the marathon banner', () => {
    const html = renderWrapped(library, fullSummary(), 'https://m.example');
    expect(html).toContain('<meta property="og:title" content="Ana\'s 2026 in metrack">');
    expect(html).toMatch(/og:description" content="12 movies · 80 episodes · 2 games finished/);
    expect(html).toContain(`og:image" content="https://m.example/u/ana/images/${HASH_BANNER}?w=`);
    expect(html).toContain('summary_large_image');
  });

  it('falls back to the first best-of banner and then to none', () => {
    const summary = fullSummary();
    summary.series.binge = null;
    summary.best[0]!.items[0]!.item = wrappedItem(1, 'movie', {
      banner: `/api/images/${HASH_BANNER}`,
    });
    expect(renderWrapped(library, summary, 'https://m.example')).toContain('og:image');
    summary.best = [];
    const html = renderWrapped(library, summary, 'https://m.example');
    expect(html).not.toContain('og:image');
    expect(html).toContain('content="summary"');
  });

  it('links back to the library', () => {
    expect(renderWrapped(library, fullSummary())).toContain('href="/u/ana/"');
  });

  it('shows no pending item when computed from public data only', () => {
    const data = input({
      movies: [
        movie({ id: 1, title: 'Shown', status: 'completed', finishedAt: '2026-01-05' }),
        movie({
          id: 2,
          title: 'Secret Film',
          status: 'completed',
          finishedAt: '2026-01-06',
          rating: 7,
          review: 'private words',
          pendingReview: true,
        }),
      ],
    });
    const shown = buildLibrary(data, englishMessages);
    const summary = computeWrapped({ ...data, playtime: [] }, wrappedPeriodOf(2026), {
      publicOnly: true,
    });
    const html = renderWrapped(shown, summary);
    expect(html).toContain('Shown');
    expect(html).not.toContain('Secret Film');
    expect(html).not.toContain('private words');
    const everything = computeWrapped({ ...data, playtime: [] }, wrappedPeriodOf(2026));
    expect(renderWrapped(shown, everything)).toContain('Secret Film');
  });

  it('only uses images the public image route serves', () => {
    const data = input({
      movies: [
        movie({
          id: 1,
          status: 'completed',
          finishedAt: '2026-01-05',
          cover: `/api/images/${HASH_COVER}`,
          banner: `/api/images/${HASH_BANNER}`,
          rating: 7,
        }),
      ],
      series: [series({ id: 1, cover: `/api/images/${HASH_A}` })],
      seasons: [season({ id: 1, seriesId: 1, status: 'completed', finishedAt: '2026-02-02' })],
    });
    const shown = buildLibrary(data, englishMessages);
    const summary = computeWrapped({ ...data, playtime: [] }, wrappedPeriodOf(2026), {
      publicOnly: true,
    });
    const html = renderWrapped(shown, summary, 'https://m.example');
    const served = publishedImageHashes(shown);
    const used = [...html.matchAll(/\/images\/([0-9a-f]{64})/g)].map((m) => m[1]!);
    expect(used.length).toBeGreaterThan(0);
    for (const hash of used) expect(served.has(hash)).toBe(true);
  });

  it('is written in Spanish by default', () => {
    const shown = buildLibrary(input({ movies: [movie({ id: 1, status: 'completed' })] }));
    expect(renderWrapped(shown, fullSummary())).toContain('El 2026 de @');
  });
});

describe('the wrapped links of the statistics page', () => {
  it('list each available year, newest first, and nothing without years', () => {
    const html = renderStats(library, [2025, 2026]);
    expect(html.indexOf(wrappedPath('ana', 2026))).toBeGreaterThan(-1);
    expect(html.indexOf(wrappedPath('ana', 2026))).toBeLessThan(
      html.indexOf(wrappedPath('ana', 2025)),
    );
    expect(renderStats(library)).not.toContain('wrapped-links');
  });
});
