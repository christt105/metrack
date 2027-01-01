import type { Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ImportedSeriesItem, ImportItem, ImportOutcome } from '@metrack/domain';
import { hashSecret } from '../src/auth/hashSecret.js';
import { IMPORT_BUDGET } from '../src/import/IMPORT_BUDGET.js';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import { D1_OWNER } from './support/d1Backend.js';
import { applyD1Migrations } from './support/d1Migrations.js';
import type { FakeImportSeries } from './support/FakeImportSeries.js';
import { ImportNetwork } from './support/ImportNetwork.js';
import { solidImage } from './support/sampleImages.js';
import { localMiniflare } from './support/localMiniflare.js';
import { SubrequestCounter } from './support/SubrequestCounter.js';

const FREE_PLAN_SUBREQUESTS = 50;
const SECRET = 'mt_import-budget-secret';

const fake = (tmdbId: number, seasons: number[]): FakeImportSeries => ({
  tmdbId,
  tvmazeId: 9000 + tmdbId,
  imdbId: null,
  tvdbId: 7000 + tmdbId,
  name: `Series ${tmdbId}`,
  seasons,
});
const SHORT = fake(500, [6]);
const LONG = fake(
  600,
  Array.from({ length: 40 }, () => 25),
);
const HUGE = fake(800, [40, 6]);
const MANY = [901, 902, 903, 904, 905].map((tmdbId) => fake(tmdbId, [8, 8]));
const LISTED = [911, 912, 913].map((tmdbId) => fake(tmdbId, [8, 8]));
const LISTED_LONG = fake(
  920,
  Array.from({ length: 40 }, () => 25),
);
const MOVIES = [1, 2, 3, 4, 5, 6].map((n) => ({
  tmdbId: 700 + n,
  imdbId: `tt900000${n}`,
  title: `Movie ${n}`,
}));

const network = new ImportNetwork([SHORT, LONG, HUGE, ...MANY, ...LISTED, LISTED_LONG], MOVIES);
network.oversized.add('800/1');
const counter = new SubrequestCounter();

const DLCS = new Map([
  [12, 11],
  [13, 11],
]);
const COVER = await solidImage(8, 8, 'png', { r: 1, g: 2, b: 3 });

function works(input: string | URL | Request, init?: RequestInit): Response | undefined {
  const url = new URL(input instanceof Request ? input.url : input.toString());
  if (url.hostname === 'id.twitch.tv')
    return Response.json({ access_token: 't', expires_in: 3600 });
  if (url.hostname === 'api.igdb.com') {
    const id = Number(/where id = (\d+);/.exec(String(init?.body))?.[1] ?? 10);
    const parent = DLCS.get(id);
    return Response.json([
      {
        id,
        name: `Game ${id}`,
        first_release_date: Date.UTC(2019, 0, 1) / 1000,
        cover: { url: `//images.igdb.com/igdb/image/upload/t_thumb/co${id}.jpg` },
        ...(parent ? { game_type: { type: 'DLC' }, parent_game: parent } : {}),
      },
    ]);
  }
  if (url.hostname === 'openlibrary.org') {
    if (url.pathname.startsWith('/works/')) return Response.json({});
    const n = Number(/OL(\d+)W/.exec(url.searchParams.get('q') ?? '')?.[1] ?? 1);
    return Response.json({
      docs: [{ key: `/works/OL${n}W`, title: `Book ${n}`, author_name: ['A'], cover_i: n }],
    });
  }
  if (url.hostname === 'covers.openlibrary.org' || url.hostname === 'images.igdb.com') {
    return new Response(new Uint8Array(COVER));
  }
  return undefined;
}
let miniflare: Miniflare;
let rawDb: D1Database;
let app: ReturnType<typeof createWorkerApp>;

beforeAll(async () => {
  vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
    counter.fetch += 1;
    return Promise.resolve(works(input, init) ?? network.fetch(input));
  });
  miniflare = localMiniflare({ d1: 'metrack-import-budget' });
  const DB = await miniflare.getD1Database('DB');
  rawDb = DB as unknown as D1Database;
  await applyD1Migrations(DB);
  await DB.batch(
    [
      D1_OWNER,
      `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'test', '${hashSecret(SECRET)}', 'write', '2026-01-01T00:00:00.000Z')`,
    ].map((sql) => DB.prepare(sql)),
  );
  app = createWorkerApp({
    DB: counter.database(DB as never),
    IMAGES: {},
    IMAGE_ENCODED_BY: 'client',
    TMDB_API_KEY: 'key',
    IGDB_CLIENT_ID: 'c',
    IGDB_CLIENT_SECRET: 's',
  } as unknown as WorkerEnv);
}, 60_000);

afterAll(async () => {
  vi.unstubAllGlobals();
  await miniflare.dispose();
});

async function request(path: string, body?: unknown): Promise<{ body: unknown; spent: number }> {
  counter.reset();
  const response = await app.request(`http://localhost${path}`, {
    headers: { authorization: `Bearer ${SECRET}`, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
  });
  const spent = counter.billed;
  const text = await response.text();
  expect(response.status, text).toBe(200);
  expect(spent, counter.sql.join('\n')).toBeLessThanOrEqual(FREE_PLAN_SUBREQUESTS);
  return { body: JSON.parse(text), spent };
}

const DONE = {
  status: 'completed',
  startedOn: '2024-01-01',
  finishedOn: '2024-02-01',
  rating: 6,
} as const;

function itemFor({ tmdbId, seasons }: FakeImportSeries): ImportedSeriesItem {
  return {
    kind: 'series',
    key: `series-${tmdbId}`,
    tmdbId,
    seasons: seasons.map((count, i) => ({
      number: i + 1,
      episodes: Array.from({ length: count }, (_, n) => ({
        tmdbId: ImportNetwork.episodeId(tmdbId, i + 1, n + 1),
        watchedOn: '2024-01-01',
      })),
    })),
  };
}

const movieItem = (n: number): ImportItem => ({
  kind: 'movie',
  key: `movie-${n}`,
  tmdbId: 700 + n,
  watchedOn: '2024-01-01',
});

/** Sends the items again until none is pending, as the web app does. */
async function applyAll(items: ImportItem[]): Promise<{ spent: number[]; added: number }> {
  let pending = items;
  const spent: number[] = [];
  let added = 0;
  while (pending.length > 0) {
    expect(spent.length).toBeLessThan(80);
    const answer = await request('/api/import/apply', { items: pending });
    spent.push(answer.spent);
    const { outcomes } = answer.body as { outcomes: ImportOutcome[] };
    added += outcomes.reduce((sum, outcome) => sum + outcome.added, 0);
    expect(outcomes.filter((o) => o.result === 'failed' || o.rejected > 0)).toEqual([]);
    pending = outcomes.flatMap((outcome) => {
      const item = pending.find(({ key }) => key === outcome.key);
      if (!item || (outcome.result !== 'deferred' && outcome.result !== 'partial')) return [];
      const left = outcome.pendingSeasons;
      return item.kind === 'series' && left
        ? [{ ...item, seasons: item.seasons.filter(({ number }) => left.includes(number)) }]
        : [item];
    });
  }
  return { spent, added };
}

describe('importing against the Workers free plan subrequest limit', { timeout: 60_000 }, () => {
  it('stays within the limit and the budgeted cost for movies', async () => {
    const one = await request('/api/import/apply', { items: [movieItem(1)] });
    expect(one.spent).toBeLessThanOrEqual(IMPORT_BUDGET.overhead + IMPORT_BUDGET.movie);
    const rest = await applyAll([2, 3, 4, 5].map(movieItem));
    expect(rest.added).toBe(4);
    expect(rest.spent).toHaveLength(1);
  });

  it('adds a short series in one request within its budgeted cost', async () => {
    const { spent, added } = await applyAll([itemFor(SHORT)]);
    expect(added).toBe(6);
    expect(spent).toHaveLength(1);
    const budgeted =
      IMPORT_BUDGET.overhead +
      IMPORT_BUDGET.findSeries +
      IMPORT_BUDGET.createSeries +
      IMPORT_BUDGET.createSeason +
      IMPORT_BUDGET.readCatalog +
      IMPORT_BUDGET.fetchCatalog +
      IMPORT_BUDGET.writeWatches +
      IMPORT_BUDGET.writeSeason;
    expect(spent[0], counter.sql.join('\n')).toBeLessThanOrEqual(budgeted);
  });

  it('finishes a series of 40 seasons and 1000 episodes over several requests', async () => {
    const { spent, added } = await applyAll([itemFor(LONG)]);
    expect(added, `subrequests: ${spent.join(', ')}`).toBe(1000);
    const seasons = await rawDb
      .prepare(
        `SELECT status, COUNT(*) AS n FROM season_entry JOIN season ON season.id = season_id
         JOIN series ON series.id = series_id WHERE tmdb_id = 600 GROUP BY status`,
      )
      .all();
    expect(seasons.results).toEqual([{ status: 'completed', n: 40 }]);
    const again = await request('/api/import/apply', { items: [itemFor(LONG)] });
    expect(again.body).toMatchObject({ outcomes: [{ result: 'skipped', added: 0 }] });
  });

  it('finishes a season TMDB answers with more than 1 MB', async () => {
    const { added, spent } = await applyAll([itemFor(HUGE)]);
    expect(added, `subrequests: ${spent.join(', ')}`).toBe(46);
  });

  it('finishes a full batch of new series', async () => {
    const { added, spent } = await applyAll(MANY.map(itemFor));
    expect(added, `subrequests: ${spent.join(', ')}`).toBe(80);
  });

  it('stays within it with statuses, dates and ratings, whole series planned included', async () => {
    const listed = (series: FakeImportSeries): ImportedSeriesItem => {
      const item = itemFor(series);
      return { ...item, seasons: item.seasons.map((season) => ({ ...season, tracking: DONE })) };
    };
    const planned: ImportedSeriesItem = {
      kind: 'series',
      key: 'planned',
      tmdbId: LISTED_LONG.tmdbId,
      seasons: [
        {
          number: 40,
          episodes: [],
          tracking: { status: 'planned', startedOn: null, finishedOn: null, rating: null },
        },
      ],
    };
    const movie: ImportItem = { ...movieItem(6), tracking: DONE } as ImportItem;
    const { added, spent } = await applyAll([...LISTED.map(listed), movie, planned]);
    expect(added, `subrequests: ${spent.join(', ')}`).toBe(49);
    const all = await applyAll([listed(LISTED_LONG)]);
    expect(all.added, `subrequests: ${all.spent.join(', ')}`).toBe(1000);
    const again = await request('/api/import/apply', {
      items: [...LISTED.map(listed), movie, listed(LISTED_LONG)],
    });
    expect((again.body as { outcomes: ImportOutcome[] }).outcomes.map((o) => o.result)).toEqual(
      Array.from({ length: 5 }, () => 'skipped'),
    );
  });

  const work = (kind: 'game' | 'book', externalId: string, over = {}): ImportItem => ({
    kind,
    key: externalId,
    externalId,
    entryId: null,
    completed: true,
    completedOn: '2024-01-01',
    ...over,
  });

  async function cost(item: ImportItem): Promise<{ spent: number; outcome: ImportOutcome }> {
    const { body, spent } = await request('/api/import/apply', { items: [item] });
    const [outcome] = (body as { outcomes: ImportOutcome[] }).outcomes;
    expect(outcome?.result, JSON.stringify(outcome)).toBe('imported');
    return { spent, outcome: outcome as ImportOutcome };
  }

  it('stays within the budgeted cost of adding and completing a game', async () => {
    const limit = IMPORT_BUDGET.overhead + IMPORT_BUDGET.game;
    for (const id of ['12', '13', '11']) {
      expect((await cost(work('game', id))).spent, id).toBeLessThanOrEqual(limit);
    }
    const planned = await cost(work('game', '14', { completed: false, completedOn: null }));
    const done = await cost(work('game', '14'));
    expect(planned.spent).toBeLessThanOrEqual(limit);
    expect(done.spent).toBeLessThanOrEqual(limit);
    const linked = await rawDb
      .prepare('SELECT COUNT(*) AS n FROM videogame_entry WHERE parent_id IS NOT NULL')
      .all();
    expect(linked.results).toEqual([{ n: 2 }]);
  });

  it('stays within the budgeted cost of adding a book and copying its cover', async () => {
    const { spent, outcome } = await cost(work('book', 'OL1W'));
    expect(spent).toBeLessThanOrEqual(IMPORT_BUDGET.overhead + IMPORT_BUDGET.book);
    const books = [outcome.entryId];
    for (const id of ['OL2W', 'OL3W']) books.push((await cost(work('book', id))).outcome.entryId);
    expect((await request('/api/import/artwork', { books })).spent).toBeLessThanOrEqual(30);
  });

  it('stays within it with full batches of games, books and their artwork', async () => {
    const batch = [
      ...[21, 22, 23].map((id) => work('game', String(id))),
      ...['OL24W', 'OL25W'].map((id) => work('book', id)),
    ];
    const { spent } = await applyAll(batch);
    expect(Math.max(...spent), spent.join(', ')).toBeLessThanOrEqual(FREE_PLAN_SUBREQUESTS);
    for (let left = 1; left > 0;) {
      const answer = await request('/api/import/artwork', { books: [] });
      left = (answer.body as { games: number }).games;
    }
    for (const path of [
      '/api/import/works?kind=game&title=Game%2010&year=2001',
      '/api/import/works?kind=book&title=Book%201&author=A&year=2001',
    ]) {
      expect((await request(path)).spent, path).toBeLessThanOrEqual(25);
    }
  });

  it('reads each season once in the dry run', async () => {
    const before = network.calls.length;
    await request('/api/import/series/600/episodes?seasons=1,2,3,4');
    expect(network.calls.slice(before)).toHaveLength(4);
  });

  it('reads a season over 1 MB in the dry run over several requests', async () => {
    const whole = await request('/api/import/series/800/episodes?seasons=1,2');
    expect(whole.body).toMatchObject({ unread: [1], large: [1] });
    const spent: number[] = [];
    let read = 0;
    let next: number | null = 1;
    while (next !== null) {
      const answer = await request(`/api/import/series/800/seasons/1/episodes?from=${next}`);
      const part = answer.body as { episodes: unknown[]; next: number | null };
      spent.push(answer.spent);
      read += part.episodes.length;
      next = part.next;
    }
    expect(read).toBe(40);
    expect(spent).toHaveLength(3);
    expect(Math.max(...spent), spent.join(', ')).toBeLessThanOrEqual(25);
  });

  it('stays far from the limit in the dry run', async () => {
    const refs = MANY.map((series) => `series:tvmaze:${series.tvmazeId}`).join(',');
    for (const path of [
      `/api/import/titles?refs=${refs}`,
      '/api/import/series/600',
      '/api/import/series/600/episodes?seasons=1,2,3,4',
      '/api/import/tvmaze/9600/episodes',
      '/api/import/search?kind=series&title=Series%20600',
      '/api/import/search?kind=movie&title=Movie%201',
      `/api/import/titles?refs=${MOVIES.slice(0, 5).map((m) => `movie:tmdb:${m.tmdbId}`)}`,
      '/api/import/series/600?regular=true',
      '/api/import/series/600/episodes?seasons=1,2,3,4&regular=true',
    ]) {
      expect((await request(path)).spent, path).toBeLessThanOrEqual(25);
    }
  });
});
