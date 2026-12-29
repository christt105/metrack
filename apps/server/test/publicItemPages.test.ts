import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { renderDetail, type PublicKind } from '@metrack/site';
import {
  emptyBook,
  emptyMovie,
  emptySeason,
  emptySeries,
  emptyVideogame,
} from '../src/media/emptyEntities.js';
import { loadItemLibrary } from '../src/site/loadItemLibrary.js';
import { loadLibrary } from '../src/site/loadLibrary.js';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import { createD1Repositories } from '../src/storage/d1/createD1Repositories.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import { createD1Backend } from './support/d1Backend.js';
import type { D1Harness } from './support/D1Harness.js';
import type { ReadMeter } from './support/ReadMeter.js';
import { meterReads } from './support/meterReads.js';
import { OWNER_SCOPE } from './support/ownerScope.js';

const backend = createD1Backend();
const meter: ReadMeter = { rowsRead: 0, queries: 0 };
const ids: Record<string, [PublicKind, number]> = {};
let db: D1Database;
let repositories: Repositories;

beforeAll(async () => {
  const harness = (await backend.open()) as D1Harness;
  db = harness.db;
  repositories = harness.repositories(OWNER_SCOPE);
  await harness.run("UPDATE user SET handle = 'Ana' WHERE id = 1");
  await harness.run('INSERT INTO user_setting (user_id, public_page) VALUES (1, 1)');
  await harness.run(
    'INSERT INTO user (id, name, email, created_at, role) VALUES (2, ?, NULL, ?, ?)',
    'Bo',
    '2026-01-01T00:00:00.000Z',
    'trusted',
  );

  const dune = await repositories.movies.create({
    ...emptyMovie(),
    title: 'Dune',
    slug: 'dune',
    status: 'completed',
    rating: 6,
    finishedAt: '2026-02-01',
    overview: 'Sand & spice',
    review: 'Better than [[arrival|that one]], see [[Folder/Show.md]], [[Gone]] and **bold**.',
    tags: ['scifi'],
  });
  const arrival = await repositories.movies.create({
    ...emptyMovie(),
    title: 'Arrival',
    slug: 'arrival',
    status: 'completed',
    rating: 7,
    finishedAt: '2026-01-01',
  });
  await repositories.movies.create({ ...emptyMovie(), title: 'Pending', pendingReview: true });
  const show = await repositories.series.create({
    ...emptySeries(),
    title: 'Show',
    slug: 'Show',
    review: 'A series review with [[dune]].',
  });
  const first = await repositories.seasons.create({
    ...emptySeason(),
    seriesId: show.id,
    number: 1,
    status: 'completed',
    rating: 5,
    finishedAt: '2026-03-01',
    slug: 'show-s1',
    review: 'Season one links [[Show]].',
  });
  const second = await repositories.seasons.create({
    ...emptySeason(),
    seriesId: show.id,
    number: 2,
    status: 'in_progress',
    slug: 'show-s2',
  });
  await repositories.seasons.create({
    ...emptySeason(),
    seriesId: show.id,
    number: 3,
    pendingReview: true,
  });
  const solo = await repositories.series.create({ ...emptySeries(), title: 'Solo' });
  const onlySeason = await repositories.seasons.create({
    ...emptySeason(),
    seriesId: solo.id,
    number: 1,
    status: 'completed',
  });
  const hidden = await repositories.series.create({ ...emptySeries(), title: 'Hidden' });
  await repositories.seasons.create({
    ...emptySeason(),
    seriesId: hidden.id,
    number: 1,
    pendingReview: true,
  });
  const bare = await repositories.series.create({ ...emptySeries(), title: 'No seasons' });
  const game = await repositories.videogames.create({
    ...emptyVideogame(),
    title: 'Celeste',
    status: 'completed',
    rating: 7,
    platforms: ['Switch'],
    developer: 'Maddy',
    achievementsUnlocked: 8,
    achievementsTotal: 10,
    review: 'Plays like [[dune]].',
  });
  const base = await repositories.videogames.create({
    ...emptyVideogame(),
    title: 'Silksong',
    status: 'completed',
  });
  const dlc = await repositories.videogames.create({
    ...emptyVideogame(),
    title: 'Sea of Sorrow',
    gameType: 'dlc',
    parentId: base.id,
    status: 'in_progress',
  });
  await repositories.videogames.create({
    ...emptyVideogame(),
    title: 'Pending DLC',
    parentId: base.id,
    pendingReview: true,
  });
  const book = await repositories.books.create({
    ...emptyBook(),
    title: 'Dune book',
    authors: ['Frank'],
    status: 'completed',
  });
  Object.assign(ids, {
    dune: ['movie', dune.id],
    arrival: ['movie', arrival.id],
    show: ['series', show.id],
    first: ['season', first.id],
    second: ['season', second.id],
    solo: ['series', solo.id],
    onlySeason: ['season', onlySeason.id],
    hidden: ['series', hidden.id],
    bare: ['series', bare.id],
    game: ['videogame', game.id],
    base: ['videogame', base.id],
    dlc: ['videogame', dlc.id],
    book: ['book', book.id],
  });
});

afterAll(() => backend.dispose());

async function fromLibrary(kind: PublicKind, id: number, origin: string): Promise<string | null> {
  const profiles = repositories.profiles;
  const library = await loadLibrary(
    repositories,
    OWNER_SCOPE,
    1,
    'ana',
    await profiles.get(1),
    'es',
  );
  return renderDetail(library, kind, id, origin);
}

async function fromItem(kind: PublicKind, id: number, origin: string): Promise<string | null> {
  const library = await loadItemLibrary(
    repositories,
    repositories.profiles,
    OWNER_SCOPE,
    1,
    'Ana',
    kind,
    id,
    'es',
  );
  return library === null ? null : renderDetail(library, kind, id, origin);
}

describe('the item library', () => {
  it.each(
    Object.keys({
      dune: 0,
      arrival: 0,
      show: 0,
      first: 0,
      second: 0,
      solo: 0,
      onlySeason: 0,
      hidden: 0,
      bare: 0,
      game: 0,
      base: 0,
      dlc: 0,
      book: 0,
    }),
  )('renders %s exactly as the whole library does', async (name) => {
    const [kind, id] = ids[name]!;
    const expected = await fromLibrary(kind, id, 'https://metrack.test');
    expect(await fromItem(kind, id, 'https://metrack.test')).toBe(expected);
    if (name !== 'hidden') expect(expected).not.toBeNull();
  });

  it('links a base game and its shown DLC both ways', async () => {
    const base = (await fromItem(...ids.base!, ''))!;
    expect(base).toContain(`href="/u/ana/videogame/${ids.dlc![1]}"`);
    expect(base).not.toContain('Pending DLC');
    expect(await fromItem(...ids.dlc!, '')).toContain(`href="/u/ana/videogame/${ids.base![1]}"`);
  });

  it('resolves the wikilinks of a review to the linked items', async () => {
    const [kind, id] = ids.dune!;
    const html = (await fromItem(kind, id, ''))!;
    expect(html).toContain(`href="/u/ana/movie/${ids.arrival![1]}">that one</a>`);
    expect(html).toContain(`href="/u/ana/series/${ids.show![1]}">Folder/Show.md</a>`);
    expect(html).not.toContain('Gone</a>');
  });

  it('answers null for ids the user does not have or items pending review', async () => {
    expect(await fromItem('movie', 9999, '')).toBeNull();
    expect(await fromItem('movie', 3, '')).toBeNull();
    expect(await fromItem('season', 9999, '')).toBeNull();
  });

  it('does not show another user a title they have no entry for', async () => {
    const scope = new FixedUserScope(2);
    const other = createD1Repositories(db, scope);
    const library = await loadItemLibrary(
      other,
      other.profiles,
      scope,
      2,
      'bo',
      'movie',
      ids.dune![1],
      'es',
    );
    expect(library).toBeNull();
  });
});

describe('the item page route', () => {
  const app = (): ReturnType<typeof createWorkerApp> =>
    createWorkerApp({
      DB: meterReads(db, meter),
      IMAGES: {},
      IMAGE_ENCODED_BY: 'server',
    } as unknown as WorkerEnv);
  const visit = async (path: string): Promise<{ status: number; rows: number }> => {
    meter.rowsRead = 0;
    meter.queries = 0;
    const response = await app().request(`http://localhost${path}`);
    await response.arrayBuffer();
    return { status: response.status, rows: meter.rowsRead };
  };

  it.each(['movie', 'series', 'season', 'videogame', 'book'])(
    'reads 3 rows or fewer for an unknown %s id',
    async (kind) => {
      const result = await visit(`/u/ana/${kind}/987654`);
      expect(result.status).toBe(404);
      expect(result.rows).toBeLessThanOrEqual(3);
    },
  );

  it('does not store a render for an unknown id', async () => {
    await visit('/u/ana/movie/987654');
    const row = await db.prepare('SELECT COUNT(*) AS n FROM public_render').first();
    expect(Number(row?.n)).toBe(0);
  });

  it('reads as little for the comments of a series with many seasons as for a short one', async () => {
    const long = await repositories.series.create({ ...emptySeries(), title: 'Long' });
    for (let number = 1; number <= 30; number++) {
      await repositories.seasons.create({ ...emptySeason(), seriesId: long.id, number });
    }
    const short = await visit(`/api/public/comments/ana/series/${ids.solo![1]}`);
    const result = await visit(`/api/public/comments/ana/series/${long.id}`);
    expect(result.status).toBe(200);
    expect(result.rows).toBe(short.rows);
    expect(result.rows).toBeLessThanOrEqual(12);
  });

  it('renders a known item and serves the second visit from the stored page', async () => {
    const [kind, id] = ids.dune!;
    const plain = await visit(`/u/ana/movie/${ids.arrival![1]}`);
    const cold = await visit(`/u/ana/${kind}/${id}`);
    const warm = await visit(`/u/ana/${kind}/${id}`);
    expect(cold.status).toBe(200);
    expect(warm.status).toBe(200);
    expect(warm.rows).toBeLessThanOrEqual(3);
    expect(plain.rows).toBeLessThanOrEqual(12);
  });
});
