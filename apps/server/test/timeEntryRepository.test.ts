import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { emptyBook, emptyVideogame } from '../src/media/emptyEntities.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import { OWNER_ID } from '../src/users/OWNER_ID.js';
import { createBackends } from './support/backends.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import type { StorageHarness } from './support/StorageHarness.js';

const FRIEND = 2;

const backends = createBackends();

afterAll(async () => {
  for (const backend of backends) await backend.dispose();
});

describe.each(backends)('$name: time entries', (backend) => {
  let harness: StorageHarness;
  let owner: Repositories;
  let friend: Repositories;
  let gameId: number;
  let bookId: number;

  const days = async (repositories: Repositories, kind: 'videogame' | 'book', id: number) =>
    (await repositories.timeEntries.listFor(kind, id)).map(({ date, minutes }) => [date, minutes]);

  beforeEach(async () => {
    harness = await backend.open();
    await harness.run(
      "INSERT INTO user (id, name, email, created_at, role) VALUES (?, 'Friend', NULL, '2026-01-01', 'normal')",
      FRIEND,
    );
    owner = harness.repositories(OWNER_SCOPE);
    friend = harness.repositories(new FixedUserScope(FRIEND));
    gameId = (await owner.videogames.create({ ...emptyVideogame(), title: 'Celeste' })).id;
    bookId = (await owner.books.create({ ...emptyBook(), title: 'Dune' })).id;
  });

  it('adds minutes to the day of an item and keeps its total as the sum of its entries', async () => {
    await owner.timeEntries.add('videogame', gameId, '2026-03-02', 60);
    await owner.timeEntries.add('videogame', gameId, '2025-12-31', 30);
    await owner.timeEntries.add('videogame', gameId, '2026-03-02', 45);
    await owner.timeEntries.add('book', bookId, '2026-01-10', 20);
    expect(await days(owner, 'videogame', gameId)).toEqual([
      ['2025-12-31', 30],
      ['2026-03-02', 105],
    ]);
    expect((await owner.videogames.get(gameId))?.timeSpentMinutes).toBe(135);
    expect((await owner.books.get(bookId))?.timeSpentMinutes).toBe(20);
    expect((await owner.timeEntries.list()).map(({ kind, itemId }) => [kind, itemId])).toEqual([
      ['book', bookId],
      ['videogame', gameId],
      ['videogame', gameId],
    ]);
  });

  it('changes an entry in place, or merges it into the entry of the day it moves to', async () => {
    await owner.timeEntries.add('book', bookId, '2026-01-10', 20);
    await owner.timeEntries.add('book', bookId, '2026-01-12', 40);
    const [first, second] = await owner.timeEntries.listFor('book', bookId);
    await owner.timeEntries.update({ ...first!, date: '2026-01-11', minutes: 25 });
    expect((await owner.timeEntries.listFor('book', bookId))[0]).toEqual({
      ...first,
      date: '2026-01-11',
      minutes: 25,
    });
    expect((await owner.books.get(bookId))?.timeSpentMinutes).toBe(65);
    await owner.timeEntries.update({ ...first!, date: '2026-01-12', minutes: 25 });
    const merged = await owner.timeEntries.listFor('book', bookId);
    expect(merged.map(({ id, date, minutes }) => [id, date, minutes])).toEqual([
      [second!.id, '2026-01-12', 65],
    ]);
    expect((await owner.books.get(bookId))?.timeSpentMinutes).toBe(65);
  });

  it('leaves the item without time once its last entry is deleted', async () => {
    await owner.timeEntries.add('videogame', gameId, '2026-03-02', 60);
    await owner.timeEntries.add('videogame', gameId, '2026-03-03', 15);
    const [first, second] = await owner.timeEntries.listFor('videogame', gameId);
    await owner.timeEntries.delete(first!);
    expect((await owner.videogames.get(gameId))?.timeSpentMinutes).toBe(15);
    await owner.timeEntries.delete(second!);
    expect(await owner.timeEntries.listFor('videogame', gameId)).toEqual([]);
    expect((await owner.videogames.get(gameId))?.timeSpentMinutes).toBeNull();
  });

  it('keeps the undated part of the total through entry writes and sets it apart', async () => {
    await owner.books.update(bookId, { timeSpentMinutes: 100 });
    await owner.timeEntries.add('book', bookId, '2026-01-10', 20);
    await owner.timeEntries.add('book', bookId, '2026-01-12', 40);
    expect((await owner.books.get(bookId))?.timeSpentMinutes).toBe(160);
    const [first, second] = await owner.timeEntries.listFor('book', bookId);
    await owner.timeEntries.update({ ...first!, minutes: 50 });
    expect((await owner.books.get(bookId))?.timeSpentMinutes).toBe(190);
    await owner.timeEntries.update({ ...first!, date: '2026-01-12', minutes: 50 });
    expect((await owner.books.get(bookId))?.timeSpentMinutes).toBe(190);
    await owner.timeEntries.delete(second!);
    expect(await owner.timeEntries.listFor('book', bookId)).toEqual([]);
    expect((await owner.books.get(bookId))?.timeSpentMinutes).toBe(100);
    await owner.timeEntries.setUndated('book', bookId, 0);
    expect((await owner.books.get(bookId))?.timeSpentMinutes).toBeNull();
    await owner.timeEntries.add('book', bookId, '2026-01-10', 20);
    await owner.timeEntries.setUndated('book', bookId, 15);
    expect((await owner.books.get(bookId))?.timeSpentMinutes).toBe(35);
    await owner.timeEntries.setUndated('book', bookId, 0);
    expect((await owner.books.get(bookId))?.timeSpentMinutes).toBe(20);
    await owner.timeEntries.setUndated('videogame', gameId, 90);
    await owner.timeEntries.add('videogame', gameId, '2026-03-02', 10);
    expect((await owner.videogames.get(gameId))?.timeSpentMinutes).toBe(100);
  });

  it('leaves a game with Steam playtime snapshots alone when setting its undated time', async () => {
    const update = {
      videogameId: gameId,
      lastPlayedAt: null,
      entry: true,
      snapshot: true,
      day: false,
    };
    await owner.steamLibrary.apply(OWNER_ID, [{ ...update, minutes: 600 }], '2026-12-05T03:00:00Z');
    await owner.timeEntries.setUndated('videogame', gameId, 5);
    expect((await owner.videogames.get(gameId))?.timeSpentMinutes).toBe(600);
  });

  it('never touches the time of a game with Steam playtime snapshots', async () => {
    const update = {
      videogameId: gameId,
      lastPlayedAt: null,
      entry: true,
      snapshot: true,
      day: false,
    };
    await owner.steamLibrary.apply(OWNER_ID, [{ ...update, minutes: 600 }], '2026-12-05T03:00:00Z');
    await owner.timeEntries.add('videogame', gameId, '2024-05-01', 120);
    const [entry] = await owner.timeEntries.listFor('videogame', gameId);
    await owner.timeEntries.update({ ...entry!, minutes: 90 });
    expect((await owner.videogames.get(gameId))?.timeSpentMinutes).toBe(600);
    await owner.timeEntries.delete(entry!);
    expect((await owner.videogames.get(gameId))?.timeSpentMinutes).toBe(600);
    expect(
      (await owner.steamLibrary.gameSnapshots(OWNER_ID, gameId)).map(({ month }) => month),
    ).toEqual(['2026-12']);
    expect(await owner.steamLibrary.gameSnapshots(OWNER_ID, bookId + 1000)).toEqual([]);
  });

  it("keeps each user's entries apart", async () => {
    await owner.timeEntries.add('videogame', gameId, '2026-03-02', 60);
    const shared = await friend.videogames.create({ ...emptyVideogame(), title: 'Celeste' });
    await friend.timeEntries.add('videogame', shared.id, '2026-03-02', 10);
    const [mine] = await owner.timeEntries.listFor('videogame', gameId);
    await friend.timeEntries.delete(mine!);
    await friend.timeEntries.update({ ...mine!, minutes: 1 });
    expect(await days(owner, 'videogame', gameId)).toEqual([['2026-03-02', 60]]);
    expect((await owner.videogames.get(gameId))?.timeSpentMinutes).toBe(60);
    expect((await friend.timeEntries.list()).map(({ minutes }) => minutes)).toEqual([10]);
  });

  it('removes the entries with the item and with the user', async () => {
    await owner.timeEntries.add('videogame', gameId, '2026-03-02', 60);
    await owner.timeEntries.add('book', bookId, '2026-03-02', 60);
    const game = await friend.videogames.create({ ...emptyVideogame(), title: 'Hades' });
    await friend.timeEntries.add('videogame', game.id, '2026-03-02', 10);
    await owner.videogames.delete(gameId);
    expect((await owner.timeEntries.list()).map(({ kind }) => kind)).toEqual(['book']);
    await owner.books.delete(bookId);
    expect(await owner.timeEntries.list()).toEqual([]);
    await harness.run('DELETE FROM user WHERE id = ?', FRIEND);
    expect(await harness.query('SELECT * FROM time_entry')).toEqual([]);
  });
});
