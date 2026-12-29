import { describe, expect, it } from 'vitest';
import { MalFormatError, ratingFromMal, readAnimeTitle, readMalEntries } from '../src/index.js';
import type { MalFields } from '../src/index.js';

const LATEST = '2026-06-02';
const FIELDS: MalFields = {
  series_animedb_id: '900001',
  series_title: 'Clockwork Orchard',
  series_type: 'TV',
  series_episodes: '12',
  my_watched_episodes: '12',
  my_start_date: '2024-01-02',
  my_finish_date: '2024-02-03',
  my_score: '8',
  my_status: 'Completed',
  my_times_watched: '0',
  my_rewatching: '0',
  my_comments: '',
  my_tags: '',
};
const read = (...changes: Partial<MalFields>[]) =>
  readMalEntries(
    changes.map((change, i) => ({
      ...FIELDS,
      series_animedb_id: String(900001 + i),
      ...(change as MalFields),
    })),
    LATEST,
  );

describe('readMalEntries', () => {
  it('reads what the import uses of an entry', () => {
    expect(read({})).toEqual({
      entries: [
        {
          malId: 900001,
          title: 'Clockwork Orchard',
          movie: false,
          total: 12,
          watched: 12,
          status: 'completed',
          score: 8,
          startedOn: '2024-01-02',
          finishedOn: '2024-02-03',
        },
      ],
      extras: { dates: 0, rewatched: 0, comments: 0, tags: 0 },
    });
  });

  it.each([
    ['Watching', 'in_progress'],
    ['Completed', 'completed'],
    ['On-Hold', 'paused'],
    ['Dropped', 'dropped'],
    ['Plan to Watch', 'planned'],
  ])('reads the status %s as %s', (my_status, status) => {
    expect(read({ my_status }).entries[0]?.status).toBe(status);
  });

  it('takes 0000-00-00 as no date and never completes a partial one', () => {
    const { entries, extras } = read(
      { my_start_date: '0000-00-00', my_finish_date: '' },
      { my_start_date: '2020-00-00', my_finish_date: '2020-05-00' },
      { my_start_date: '2023-02-30', my_finish_date: '2030-01-01' },
    );
    expect(entries.every((e) => e.startedOn === null && e.finishedOn === null)).toBe(true);
    expect(extras.dates).toBe(4);
  });

  it('drops a start after the finish', () => {
    const { entries, extras } = read({ my_start_date: '2024-03-01' });
    expect(entries[0]).toMatchObject({ startedOn: null, finishedOn: '2024-02-03' });
    expect(extras.dates).toBe(1);
  });

  it('counts what it does not import', () => {
    const { extras } = read(
      { my_times_watched: '2', my_comments: 'x', my_tags: 'a, b' },
      { my_rewatching: '1' },
    );
    expect(extras).toEqual({ dates: 0, rewatched: 2, comments: 1, tags: 1 });
  });

  it('never has more watched than the total, unless the total is unknown', () => {
    const { entries } = read(
      { my_watched_episodes: '14' },
      { my_watched_episodes: '14', series_episodes: '0' },
    );
    expect(entries.map(({ watched }) => watched)).toEqual([12, 14]);
  });

  it('counts a repeated title once', () => {
    expect(read({}, { series_animedb_id: '900001' }).entries).toHaveLength(1);
  });

  it.each([
    [{ series_animedb_id: 'x' }, 'anime[0].series_animedb_id'],
    [{ series_animedb_id: '0' }, 'anime[0].series_animedb_id'],
    [{ series_title: '' }, 'anime[0].series_title'],
    [{ my_status: 'Paused?' }, 'anime[0].my_status'],
    [{ my_score: '11' }, 'anime[0].my_score'],
    [{ my_watched_episodes: '-1' }, 'anime[0].my_watched_episodes'],
  ])('says where %o is wrong', (change, path) => {
    expect(() => read(change)).toThrow(new MalFormatError('invalid', path));
  });
});

describe('ratingFromMal', () => {
  it('converts every score', () => {
    const scores = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
    expect(scores.map((score) => ratingFromMal([score]))).toEqual([
      7,
      6,
      6,
      5,
      4,
      4,
      3,
      2,
      2,
      1,
      null,
    ]);
  });

  it('converts the mean of the scores, without the unscored ones', () => {
    expect(ratingFromMal([10, 0, 8])).toBe(6);
    expect(ratingFromMal([10, 9])).toBe(7);
    expect(ratingFromMal([7, 6])).toBe(5);
    expect(ratingFromMal([0, 0])).toBeNull();
    expect(ratingFromMal([])).toBeNull();
  });
});

describe('readAnimeTitle', () => {
  it.each([
    ['Clockwork Orchard', 'Clockwork Orchard', null, false],
    ['Clockwork Orchard 2nd Season', 'Clockwork Orchard', 2, false],
    ['Clockwork Orchard: Season 3', 'Clockwork Orchard', 3, false],
    ['Clockwork Orchard Season 2 Part 2', 'Clockwork Orchard', 2, true],
    ['Clockwork Orchard Part II', 'Clockwork Orchard', null, true],
    ['Orchard 100', 'Orchard 100', null, false],
    ['Season 2', 'Season 2', 2, false],
  ])('reads %s', (title, name, season, partial) => {
    expect(readAnimeTitle(title)).toEqual({ name, season, partial });
  });
});
