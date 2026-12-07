import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { emptyMovie, emptySeries } from '../src/media/emptyEntities.js';
import { CatalogConflictError } from '../src/storage/CatalogConflictError.js';
import { createD1Repositories } from '../src/storage/d1/createD1Repositories.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import { createBackends } from './support/backends.js';
import { createD1Backend } from './support/d1Backend.js';
import type { D1Harness } from './support/D1Harness.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import { PausingD1 } from './support/PausingD1.js';
import type { StorageHarness } from './support/StorageHarness.js';

const FRIEND = 2;
const ADD_FRIEND =
  "INSERT INTO user (id, name, email, created_at, role) VALUES (?, 'Friend', NULL, '2026-01-01', 'normal')";

const backends = createBackends();
const d1 = createD1Backend();

afterAll(async () => {
  for (const backend of [...backends, d1]) await backend.dispose();
});

describe.each(backends)('$name: catalog updates as compare-and-set', (backend) => {
  let harness: StorageHarness;
  let owner: Repositories;
  let friend: Repositories;
  let movieId: number;

  const catalogVersion = async (): Promise<number> =>
    Number(
      (await harness.query('SELECT version FROM catalog_version WHERE id = 1'))[0]?.version ?? 0,
    );

  beforeEach(async () => {
    harness = await backend.open();
    await harness.run(ADD_FRIEND, FRIEND);
    owner = harness.repositories(OWNER_SCOPE);
    friend = harness.repositories(new FixedUserScope(FRIEND));
    movieId = (await owner.movies.create({ ...emptyMovie(), tmdbId: 7, title: 'Film' })).id;
    await friend.movies.create({ ...emptyMovie(), tmdbId: 7, title: 'Film' });
  });

  it('writes nothing when a catalog field changed since the read', async () => {
    const read = (await owner.movies.get(movieId))!;
    await friend.movies.updateCatalog(movieId, { overview: 'Newer plot' });
    const version = await catalogVersion();

    await expect(
      owner.movies.updateCatalog(
        movieId,
        { overview: 'Older plot', genres: ['Drama'] },
        { expected: read },
      ),
    ).rejects.toBeInstanceOf(CatalogConflictError);
    expect(await owner.movies.get(movieId)).toMatchObject({ overview: 'Newer plot', genres: [] });
    expect(await catalogVersion()).toBe(version);
  });

  it('notices a changed field the patch does not touch, such as a relinked id', async () => {
    const read = (await owner.movies.get(movieId))!;
    await owner.movies.update(movieId, { tmdbId: 8 }, { allowSharedCatalog: true });

    await expect(
      owner.movies.updateCatalog(movieId, { overview: 'Plot' }, { expected: read }),
    ).rejects.toBeInstanceOf(CatalogConflictError);
  });

  it("ignores the user's own entry and overrides changed since the read", async () => {
    const read = (await owner.movies.get(movieId))!;
    await owner.movies.update(movieId, { status: 'completed', rating: 7 });
    await owner.movies.override(movieId, { title: 'My title' });
    await friend.movies.override(movieId, { overview: 'Friend plot' });

    await owner.movies.updateCatalog(movieId, { title: 'Provider title' }, { expected: read });
    expect(await owner.movies.get(movieId)).toMatchObject({
      title: 'My title',
      status: 'completed',
      rating: 7,
    });
    expect((await friend.movies.get(movieId))?.title).toBe('Provider title');
  });

  it('ignores the bookkeeping columns written since the read', async () => {
    const series = await owner.series.create({ ...emptySeries(), tmdbId: 9, title: 'Show' });
    await owner.series.updateCatalog(series.id, {
      nextEpisodeCheckedAt: '2026-12-07T10:00:00.000Z',
    });

    await owner.series.updateCatalog(series.id, { overview: 'Plot' }, { expected: series });
    expect((await owner.series.get(series.id))?.overview).toBe('Plot');
  });

  it('accepts an expected value that is an override the user still has', async () => {
    await owner.movies.override(movieId, { title: 'My title' });
    const read = (await owner.movies.get(movieId))!;

    await owner.movies.updateCatalog(movieId, { title: 'Provider title' }, { expected: read });
    expect((await friend.movies.get(movieId))?.title).toBe('Provider title');
  });
});

describe('d1: catalog writes held between their read and their write', () => {
  let harness: D1Harness;
  let pausing: PausingD1;
  let owner: Repositories;
  let friend: Repositories;
  let held: Repositories;
  let movieId: number;

  beforeEach(async () => {
    harness = (await d1.open()) as D1Harness;
    await harness.run(ADD_FRIEND, FRIEND);
    pausing = new PausingD1(harness.db);
    owner = harness.repositories(OWNER_SCOPE);
    friend = harness.repositories(new FixedUserScope(FRIEND));
    held = createD1Repositories(pausing, OWNER_SCOPE);
    movieId = (await owner.movies.create({ ...emptyMovie(), tmdbId: 7, title: 'Film' })).id;
  });

  it('keeps the personal edits made while a catalog write waits', async () => {
    const reached = pausing.holdNextBatch();
    const writing = held.movies.updateCatalog(movieId, { overview: 'Provider plot' });
    const release = await reached;
    await owner.movies.override(movieId, { title: 'My title' });
    await owner.movies.update(movieId, { status: 'completed', rating: 8 });
    release();
    await writing;

    expect(await owner.movies.get(movieId)).toMatchObject({
      title: 'My title',
      overview: 'Provider plot',
      status: 'completed',
      rating: 8,
    });
    expect(await owner.movies.overriddenFields(movieId)).toEqual(['title']);
  });

  it('keeps the edit another user makes while the stored values are being pinned', async () => {
    await friend.movies.create({ ...emptyMovie(), tmdbId: 7, title: 'Film' });
    const reached = pausing.holdNextBatch();
    const pinning = held.movies.pinCatalogValues(movieId, { title: 'Provider title' });
    const release = await reached;
    await friend.movies.override(movieId, { overview: 'Friend plot' });
    release();

    await expect(pinning).rejects.toBeInstanceOf(CatalogConflictError);
    expect(await friend.movies.get(movieId)).toMatchObject({ overview: 'Friend plot' });
    expect(await owner.movies.overriddenFields(movieId)).toEqual(['title']);
  });

  it('does not overwrite a catalog write that lands between the read and the write of a guarded one', async () => {
    const read = (await owner.movies.get(movieId))!;
    const versions = async () =>
      Number(
        (await harness.query('SELECT version FROM catalog_version WHERE id = 1'))[0]?.version ?? 0,
      );
    const reached = pausing.holdNextBatch();
    const writing = held.movies.updateCatalog(
      movieId,
      { overview: 'Older plot' },
      { expected: read },
    );
    const release = await reached;
    await owner.movies.updateCatalog(movieId, { overview: 'Newer plot' });
    const version = await versions();
    release();

    await expect(writing).rejects.toBeInstanceOf(CatalogConflictError);
    expect((await owner.movies.get(movieId))?.overview).toBe('Newer plot');
    expect(await versions()).toBe(version);
  });
});
