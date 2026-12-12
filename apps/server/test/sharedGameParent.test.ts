import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Videogame } from '@metrack/domain';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import { createBackends } from './support/backends.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import type { StorageHarness } from './support/StorageHarness.js';

const backends = createBackends();

afterAll(async () => {
  for (const backend of backends) await backend.dispose();
});

const newGame = (over: Partial<Omit<Videogame, 'id'>>): Omit<Videogame, 'id'> => ({
  igdbId: null,
  steamAppId: null,
  steamGridDbId: null,
  gameType: null,
  parentIgdbId: null,
  parentId: null,
  title: 'Game',
  releaseDate: null,
  overview: null,
  genres: [],
  developer: null,
  platforms: [],
  note: null,
  timeSpentMinutes: null,
  achievementsUnlocked: null,
  achievementsTotal: null,
  achievementsLastUnlockedAt: null,
  achievementsCheckedAt: null,
  lastPlayedAt: null,
  achievementUnlocks: null,
  cover: null,
  banner: null,
  slug: null,
  tags: [],
  status: 'planned',
  startedAt: null,
  finishedAt: null,
  rating: null,
  review: null,
  rewatches: [],
  pendingReview: false,
  ...over,
});

describe.each(backends)('$name shared base game of a DLC', (backend) => {
  let harness: StorageHarness;
  let alice: Repositories;
  let bob: Repositories;
  let base: number;
  let otherBase: number;
  let dlc: number;

  const parentOf = async (repos: Repositories, id: number) =>
    (await repos.videogames.get(id))?.parentId;
  const catalogParent = async (id: number) =>
    (await harness.query('SELECT shared_parent_id AS p FROM videogame WHERE id = ?', id))[0]?.p ??
    null;

  beforeEach(async () => {
    harness = await backend.open();
    await harness.run("INSERT INTO user (id, name, created_at) VALUES (2, 'Bob', 'now')");
    await harness.run("INSERT INTO user (id, name, created_at) VALUES (3, 'Carol', 'now')");
    alice = harness.repositories(OWNER_SCOPE);
    bob = harness.repositories(new FixedUserScope(2));
    base = (await alice.videogames.create(newGame({ igdbId: 1, title: 'Base' }))).id;
    otherBase = (await alice.videogames.create(newGame({ igdbId: 3, title: 'Other base' }))).id;
    dlc = (await alice.videogames.create(newGame({ igdbId: 2, title: 'DLC' }))).id;
    await bob.videogames.create(newGame({ igdbId: 1, title: 'Base' }));
    await bob.videogames.create(newGame({ igdbId: 3, title: 'Other base' }));
  });

  it('links the entry of another user who has both games when a link is made by hand', async () => {
    await bob.videogames.create(newGame({ igdbId: 2, title: 'DLC' }));
    await alice.videogames.update(dlc, { parentId: base });
    await alice.videogames.shareParent(dlc, base);
    expect(await catalogParent(dlc)).toBe(base);
    expect(await parentOf(bob, dlc)).toBe(base);
  });

  it('leaves alone a user who has not the base game, and links them when they add it', async () => {
    const carol = harness.repositories(new FixedUserScope(3));
    await carol.videogames.create(newGame({ igdbId: 2, title: 'DLC' }));
    await alice.videogames.shareParent(dlc, base);
    expect(await parentOf(carol, dlc)).toBeNull();
    const carolBase = await carol.videogames.create(newGame({ igdbId: 1, title: 'Base' }));
    const unlinked = await carol.videogames.listUnlinkedDlcsOf(carolBase.id, 1);
    expect(unlinked.map((game) => game.id)).toEqual([dlc]);
  });

  it('gives a new entry the shared base game when its user has it', async () => {
    await alice.videogames.shareParent(dlc, base);
    await bob.videogames.create(newGame({ igdbId: 2, title: 'DLC' }));
    await bob.videogames.inheritParent(dlc);
    expect(await parentOf(bob, dlc)).toBe(base);
  });

  it('does not inherit when the user lacks the base game', async () => {
    const carol = harness.repositories(new FixedUserScope(3));
    await alice.videogames.shareParent(dlc, base);
    await carol.videogames.create(newGame({ igdbId: 2, title: 'DLC' }));
    await carol.videogames.inheritParent(dlc);
    expect(await parentOf(carol, dlc)).toBeNull();
  });

  it('respects a different link another user already chose', async () => {
    await bob.videogames.create(newGame({ igdbId: 2, title: 'DLC', parentId: otherBase }));
    await alice.videogames.shareParent(dlc, base);
    expect(await parentOf(bob, dlc)).toBe(otherBase);
  });

  it('keeps the base game IGDB names instead of the one linked by hand', async () => {
    await harness.run('UPDATE videogame SET parent_igdb_id = 1 WHERE id = ?', dlc);
    await bob.videogames.create(newGame({ igdbId: 2, title: 'DLC' }));
    await alice.videogames.shareParent(dlc, otherBase);
    expect(await catalogParent(dlc)).toBeNull();
    expect(await parentOf(bob, dlc)).toBeNull();
  });

  it('does not change anyone when a user unlinks, and lets the last link correct the shared one', async () => {
    await bob.videogames.create(newGame({ igdbId: 2, title: 'DLC' }));
    await alice.videogames.shareParent(dlc, base);
    await alice.videogames.update(dlc, { parentId: null });
    expect(await parentOf(bob, dlc)).toBe(base);
    expect(await catalogParent(dlc)).toBe(base);
    await alice.videogames.update(dlc, { parentId: otherBase });
    await alice.videogames.shareParent(dlc, otherBase);
    expect(await catalogParent(dlc)).toBe(otherBase);
    expect(await parentOf(bob, dlc)).toBe(base);
  });

  it('does not link a game that has DLC of its own', async () => {
    await bob.videogames.create(newGame({ igdbId: 2, title: 'DLC' }));
    const bobOther = await bob.videogames.create(newGame({ igdbId: 4, title: 'Child' }));
    await bob.videogames.update(bobOther.id, { parentId: dlc });
    await alice.videogames.shareParent(dlc, base);
    expect(await parentOf(bob, dlc)).toBeNull();
  });
});
