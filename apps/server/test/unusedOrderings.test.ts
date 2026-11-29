import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { UnusedOrderingsCleanup } from '../src/seasons/UnusedOrderingsCleanup.js';
import type { Row } from '../src/storage/mapping/Row.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import { createBackends } from './support/backends.js';
import type { StorageHarness } from './support/StorageHarness.js';

const backends = createBackends();

afterAll(async () => {
  for (const backend of backends) await backend.dispose();
});

describe.each(backends)('$name unused orderings cleanup', (backend) => {
  let harness: StorageHarness;
  let nextTmdb = 1;

  const count = async (table: string): Promise<number> =>
    Number((await harness.query(`SELECT COUNT(*) AS n FROM ${table}`))[0]?.n);

  const seasonsOf = async (seriesId: number): Promise<string[]> =>
    (
      await harness.query(
        'SELECT episode_group, number FROM season WHERE series_id = ? ORDER BY episode_group, number',
        seriesId,
      )
    ).map((row: Row) => `${row.episode_group || 'regular'}:${row.number}`);

  async function addSeries(followedGroup: string | null | undefined): Promise<number> {
    const tmdb = nextTmdb++;
    await harness.run('INSERT INTO series (id, tmdb_id, title) VALUES (?, ?, ?)', tmdb, tmdb, 'S');
    if (followedGroup !== undefined) {
      await harness.run(
        'INSERT INTO series_entry (user_id, series_id, tmdb_episode_group) VALUES (2, ?, ?)',
        tmdb,
        followedGroup,
      );
    }
    for (const group of ['', 'arcs']) {
      for (const number of [1, 2]) {
        await harness.run(
          'INSERT INTO season (id, series_id, episode_group, number, episode_count) VALUES (?, ?, ?, ?, 2)',
          tmdb * 10 + number + (group === '' ? 0 : 4),
          tmdb,
          group,
          number,
        );
      }
    }
    for (const id of [tmdb * 10 + 1, tmdb * 10 + 5]) {
      await harness.run(
        "INSERT INTO season_episodes (season_id, episodes, source, fetched_at) VALUES (?, '[]', 'tmdb', 'now')",
        id,
      );
      await harness.run("INSERT INTO season_filler (season_id, slug) VALUES (?, 'x')", id);
    }
    await harness.run(
      "INSERT INTO series_episode_entry (user_id, series_id, watched) VALUES (2, ?, '{}')",
      tmdb,
    );
    return tmdb;
  }

  const entryOn = (seasonId: number, status = 'planned'): Promise<void> =>
    harness.run(
      "INSERT INTO season_entry (user_id, season_id, status, review) VALUES (2, ?, ?, 'good')",
      seasonId,
      status,
    );

  async function run(limit?: number): Promise<number> {
    const repos = harness.repositories(new FixedUserScope(1));
    const lines: string[] = [];
    const cleanup = new UnusedOrderingsCleanup(
      repos.seasons,
      { info: (line) => lines.push(line), error: (line) => lines.push(line) },
      limit,
    );
    return cleanup.run();
  }

  beforeEach(async () => {
    harness = await backend.open();
    nextTmdb = 1;
    await harness.run("INSERT INTO user (id, name, created_at) VALUES (2, 'Other', 'now')");
  });

  it('deletes a whole unused ordering with its catalog and filler and keeps the regular seasons', async () => {
    const series = await addSeries(null);
    const entries = await count('season_entry');
    const watches = await count('series_episode_entry');
    expect(await run()).toBe(1);
    expect(await seasonsOf(series)).toEqual(['regular:1', 'regular:2']);
    expect(await count('season_episodes')).toBe(1);
    expect(await count('season_filler')).toBe(1);
    expect(await count('season_entry')).toBe(entries);
    expect(await count('series_episode_entry')).toBe(watches);
    expect(await run()).toBe(0);
  });

  it('never deletes the regular seasons, used or not', async () => {
    const series = await addSeries(undefined);
    await run();
    expect(await seasonsOf(series)).toEqual(['regular:1', 'regular:2']);
  });

  it.each([
    ['a season entry with a review', 'planned'],
    ['an empty planned season entry', 'planned'],
    ['a completed season entry', 'completed'],
  ])('deletes nothing of an ordering with %s', async (_label, status) => {
    const series = await addSeries(null);
    await entryOn(series * 10 + 6, status);
    const entries = await count('season_entry');
    expect(await run()).toBe(0);
    expect(await seasonsOf(series)).toHaveLength(4);
    expect(await count('season_episodes')).toBe(2);
    expect(await count('season_entry')).toBe(entries);
  });

  it('deletes nothing of an ordering a series entry follows, even without season entries', async () => {
    const series = await addSeries('arcs');
    expect(await run()).toBe(0);
    expect(await seasonsOf(series)).toHaveLength(4);
  });

  it('deletes nothing of an ordering followed by one user while another has none', async () => {
    const series = await addSeries(null);
    await harness.run(
      "INSERT INTO series_entry (user_id, series_id, tmdb_episode_group) VALUES (1, ?, 'arcs')",
      series,
    );
    expect(await run()).toBe(0);
  });

  it('removes the sent alerts of the deleted seasons only', async () => {
    const series = await addSeries(null);
    for (const id of [series * 10 + 5, series * 10 + 1]) {
      await harness.run(
        "INSERT INTO release_alert (user_id, subject_type, subject_id, kind, title, message, sent_at) VALUES (2, 'season', ?, 'releases_today', 't', 'm', 'now')",
        id,
      );
    }
    await run();
    const left = await harness.query('SELECT subject_id FROM release_alert');
    expect(left.map((row) => Number(row.subject_id))).toEqual([series * 10 + 1]);
  });

  it('deletes at most the limit of orderings per pass', async () => {
    for (let i = 0; i < 4; i++) await addSeries(null);
    expect(await run(3)).toBe(3);
    expect(await count('season')).toBe(4 * 2 + 1 * 2);
    expect(await run(3)).toBe(1);
    expect(await count('season')).toBe(4 * 2);
  });
});
