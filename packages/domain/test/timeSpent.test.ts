import { describe, expect, it } from 'vitest';
import {
  averageRuntime,
  gameTimeSpent,
  itemTimeSpent,
  MAX_TIME_SPENT_MINUTES,
  placeTimeSpent,
  manualTimeSpent,
  movieTimeSpent,
  seasonEpisodeViewings,
  seasonTimeSpent,
  sumTimeSpent,
  tallyTimeSpent,
  type SeasonTimeInput,
  type YearOf,
} from '../src/index.js';

const closed = (date: string) => ({ startedAt: null, finishedAt: date });

const decemberForward: YearOf = (date) => {
  if (!date) return null;
  const year = Number(date.slice(0, 4));
  return String(date.slice(5, 7) === '12' ? year + 1 : year);
};

describe('movieTimeSpent', () => {
  const base = {
    runtime: 120,
    status: 'completed' as const,
    finishedAt: '2025-03-05',
    rewatches: [],
  };

  it('counts the runtime once for a first viewing', () => {
    expect(movieTimeSpent(base)).toEqual({ minutes: 120, byYear: { '2025': 120 } });
  });

  it('adds each finished rewatch in its own year and ignores open ones', () => {
    const spent = movieTimeSpent({
      ...base,
      rewatches: [
        closed('2026-01-01'),
        closed('2026-02-01'),
        { startedAt: '2026-03-01', finishedAt: null },
      ],
    });
    expect(spent).toEqual({ minutes: 360, byYear: { '2025': 120, '2026': 240 } });
  });

  it('keeps an undated first viewing in the total only', () => {
    expect(movieTimeSpent({ ...base, finishedAt: null })).toEqual({ minutes: 120, byYear: {} });
  });

  it('has no data without a runtime, with a zero runtime or when not completed', () => {
    expect(movieTimeSpent({ ...base, runtime: null })).toBeNull();
    expect(movieTimeSpent({ ...base, runtime: 0 })).toBeNull();
    expect(movieTimeSpent({ ...base, status: 'in_progress' })).toBeNull();
    expect(movieTimeSpent({ ...base, status: 'planned' })).toBeNull();
  });

  it('places viewings with the given year function', () => {
    const spent = movieTimeSpent(
      { ...base, finishedAt: '2025-12-05', rewatches: [closed('2026-11-30')] },
      decemberForward,
    );
    expect(spent).toEqual({ minutes: 240, byYear: { '2026': 240 } });
  });
});

describe('manualTimeSpent', () => {
  it('places the minutes in the finish year and treats null as no data', () => {
    expect(manualTimeSpent({ timeSpentMinutes: 90, finishedAt: '2026-04-01' })).toEqual({
      minutes: 90,
      byYear: { '2026': 90 },
    });
    expect(manualTimeSpent({ timeSpentMinutes: 90, finishedAt: null })).toEqual({
      minutes: 90,
      byYear: {},
    });
    expect(manualTimeSpent({ timeSpentMinutes: null, finishedAt: '2026-04-01' })).toBeNull();
    expect(manualTimeSpent({ timeSpentMinutes: 0, finishedAt: '2026-04-01' })).toBeNull();
  });

  it('places the minutes with the given year function', () => {
    expect(
      manualTimeSpent({ timeSpentMinutes: 30, finishedAt: '2026-12-01' }, decemberForward),
    ).toEqual({ minutes: 30, byYear: { '2027': 30 } });
  });
});

describe('gameTimeSpent', () => {
  const snapshots = (...pairs: [string, number][]) =>
    pairs.map(([month, minutes]) => ({ month, minutes }));

  it('is manualTimeSpent without snapshots or with a single one', () => {
    for (const finishedAt of ['2025-06-01', null]) {
      const game = { timeSpentMinutes: 300, finishedAt };
      expect(gameTimeSpent(game, [])).toEqual(manualTimeSpent(game));
      expect(gameTimeSpent(game, snapshots(['2026-11', 300]))).toEqual(manualTimeSpent(game));
    }
    expect(
      gameTimeSpent(
        { timeSpentMinutes: null, finishedAt: null },
        snapshots(['2026-11', 9], ['2026-12', 20]),
      ),
    ).toBeNull();
  });

  it('places each rise in the year it was played and the time before the first snapshot nowhere for an unfinished game', () => {
    expect(
      gameTimeSpent(
        { timeSpentMinutes: 200, finishedAt: null },
        snapshots(['2026-12', 200], ['2026-10', 100], ['2026-11', 160]),
      ),
    ).toEqual({ minutes: 200, byYear: { '2026': 100 } });
  });

  it('places a rise over missing months when they fall in one year', () => {
    expect(
      gameTimeSpent(
        { timeSpentMinutes: 160, finishedAt: null },
        snapshots(['2026-03', 100], ['2026-07', 160]),
      ),
    ).toEqual({ minutes: 160, byYear: { '2026': 60 } });
    expect(
      gameTimeSpent(
        { timeSpentMinutes: 150, finishedAt: null },
        snapshots(['2025-12', 100], ['2026-03', 150]),
      ),
    ).toEqual({ minutes: 150, byYear: { '2026': 50 } });
  });

  it('leaves a rise whose months span two years to the finish year', () => {
    const playtime = snapshots(['2025-11', 100], ['2026-01', 150]);
    expect(gameTimeSpent({ timeSpentMinutes: 150, finishedAt: null }, playtime)).toEqual({
      minutes: 150,
      byYear: {},
    });
    expect(gameTimeSpent({ timeSpentMinutes: 150, finishedAt: '2024-05-01' }, playtime)).toEqual({
      minutes: 150,
      byYear: { '2024': 150 },
    });
  });

  it('splits monthly snapshots across the year boundary', () => {
    expect(
      gameTimeSpent(
        { timeSpentMinutes: 190, finishedAt: null },
        snapshots(['2025-11', 100], ['2025-12', 130], ['2026-01', 190]),
      ),
    ).toEqual({ minutes: 190, byYear: { '2025': 30, '2026': 60 } });
  });

  it('never places a drop, and counts a later rise only above the highest snapshot', () => {
    expect(
      gameTimeSpent(
        { timeSpentMinutes: 120, finishedAt: null },
        snapshots(['2026-01', 100], ['2026-02', 50], ['2026-03', 120]),
      ),
    ).toEqual({ minutes: 120, byYear: { '2026': 20 } });
    expect(
      gameTimeSpent(
        { timeSpentMinutes: 100, finishedAt: null },
        snapshots(['2026-01', 100], ['2026-02', 50], ['2026-03', 80]),
      ),
    ).toEqual({ minutes: 100, byYear: {} });
  });

  it('keeps the time before the snapshots and typed by hand in the finish year of a finished game', () => {
    expect(
      gameTimeSpent(
        { timeSpentMinutes: 360, finishedAt: '2025-06-01' },
        snapshots(['2025-11', 200], ['2025-12', 240], ['2026-02', 300]),
      ),
    ).toEqual({ minutes: 360, byYear: { '2025': 300, '2026': 60 } });
  });

  it('is manualTimeSpent when the snapshots rise by more than the stored minutes', () => {
    const game = { timeSpentMinutes: 30, finishedAt: '2026-04-01' };
    expect(gameTimeSpent(game, snapshots(['2026-01', 10], ['2026-02', 50]))).toEqual(
      manualTimeSpent(game),
    );
  });

  it('places the months with the given year function', () => {
    expect(
      gameTimeSpent(
        { timeSpentMinutes: 150, finishedAt: null },
        snapshots(['2026-10', 60], ['2026-11', 100], ['2026-12', 150]),
        decemberForward,
      ),
    ).toEqual({ minutes: 150, byYear: { '2026': 40, '2027': 50 } });
  });
});

describe('placeTimeSpent', () => {
  const snapshots = (...pairs: [string, number][]) =>
    pairs.map(([month, minutes]) => ({ month, minutes }));
  const entries = (...pairs: [string, number][]) =>
    pairs.map(([date, minutes]) => ({ date, minutes }));

  it('is gameTimeSpent without entries, and manualTimeSpent for a book without entries', () => {
    const playtime = snapshots(['2025-11', 100], ['2025-12', 130], ['2026-01', 190]);
    for (const game of [
      { timeSpentMinutes: 190, finishedAt: null },
      { timeSpentMinutes: 360, finishedAt: '2025-06-01' },
      { timeSpentMinutes: 30, finishedAt: '2026-04-01' },
      { timeSpentMinutes: null, finishedAt: null },
    ]) {
      expect(itemTimeSpent(game, playtime, [])).toEqual(gameTimeSpent(game, playtime));
      expect(itemTimeSpent(game, [], [])).toEqual(manualTimeSpent(game));
    }
  });

  it('sums the entries of an item without snapshots, each in the year of its day', () => {
    expect(
      placeTimeSpent(
        { timeSpentMinutes: 210, finishedAt: '2026-02-01' },
        [],
        entries(['2026-01-01', 90], ['2025-12-31', 120]),
      ),
    ).toEqual({
      timeSpent: { minutes: 210, byYear: { '2025': 120, '2026': 90 } },
      steam: false,
      entryLimitMinutes: MAX_TIME_SPENT_MINUTES,
      unplacedMinutes: 0,
    });
  });

  it('counts the entries when the stored total is missing or smaller, and leaves a larger stored total to the finish year', () => {
    expect(
      itemTimeSpent({ timeSpentMinutes: null, finishedAt: null }, [], entries(['2024-05-01', 60])),
    ).toEqual({ minutes: 60, byYear: { '2024': 60 } });
    expect(
      placeTimeSpent(
        { timeSpentMinutes: 100, finishedAt: '2026-03-01' },
        [],
        entries(['2024-05-01', 60]),
      ),
    ).toMatchObject({
      timeSpent: { minutes: 100, byYear: { '2024': 60, '2026': 40 } },
      unplacedMinutes: 40,
    });
  });

  it('places the entries of a Steam game in what the snapshot rises leave, and the rest in the finish year', () => {
    const game = { timeSpentMinutes: 1000, finishedAt: '2026-12-20' };
    const playtime = snapshots(['2026-10', 700], ['2026-11', 800], ['2026-12', 1000]);
    expect(placeTimeSpent(game, playtime, [])).toEqual({
      timeSpent: { minutes: 1000, byYear: { '2026': 1000 } },
      steam: true,
      entryLimitMinutes: 700,
      unplacedMinutes: 700,
    });
    expect(
      placeTimeSpent(game, playtime, entries(['2024-03-01', 400], ['2025-06-01', 200])),
    ).toEqual({
      timeSpent: { minutes: 1000, byYear: { '2024': 400, '2025': 200, '2026': 400 } },
      steam: true,
      entryLimitMinutes: 700,
      unplacedMinutes: 100,
    });
  });

  it('places the rise of months that span two years with entries too', () => {
    expect(
      placeTimeSpent(
        { timeSpentMinutes: 150, finishedAt: null },
        snapshots(['2025-11', 100], ['2026-01', 150]),
        entries(['2025-12-15', 120]),
      ),
    ).toMatchObject({
      timeSpent: { minutes: 150, byYear: { '2025': 120 } },
      entryLimitMinutes: 150,
      unplacedMinutes: 30,
    });
  });

  it('never places more than the room the rises leave, oldest day first', () => {
    expect(
      placeTimeSpent(
        { timeSpentMinutes: 300, finishedAt: null },
        snapshots(['2026-01', 100], ['2026-02', 200]),
        entries(['2025-03-01', 150], ['2024-03-01', 120]),
      ),
    ).toEqual({
      timeSpent: { minutes: 300, byYear: { '2024': 120, '2025': 80, '2026': 100 } },
      steam: true,
      entryLimitMinutes: 200,
      unplacedMinutes: 0,
    });
  });

  it('lets the entries place the whole total when the snapshots rise by more than it', () => {
    expect(
      placeTimeSpent(
        { timeSpentMinutes: 30, finishedAt: '2026-04-01' },
        snapshots(['2026-01', 10], ['2026-02', 50]),
        entries(['2025-01-01', 20]),
      ),
    ).toMatchObject({
      timeSpent: { minutes: 30, byYear: { '2025': 20, '2026': 10 } },
      entryLimitMinutes: 30,
      unplacedMinutes: 10,
    });
  });

  it('places the entries with the given year function', () => {
    expect(
      itemTimeSpent(
        { timeSpentMinutes: null, finishedAt: null },
        [],
        entries(['2026-11-30', 30], ['2026-12-01', 45]),
        decemberForward,
      ),
    ).toEqual({ minutes: 75, byYear: { '2026': 30, '2027': 45 } });
  });
});

describe('seasonTimeSpent', () => {
  const episodes = [
    { key: 'a', runtime: 20 },
    { key: 'b', runtime: 40 },
    { key: 'c', runtime: null },
  ];
  const input = (overrides: Partial<SeasonTimeInput>): SeasonTimeInput => ({
    episodes,
    watches: {},
    skipped: new Set(),
    seriesRuntime: null,
    watchedCount: 0,
    finishedAt: null,
    ...overrides,
  });

  it('adds every viewing of every watched episode, rewatches included, by finish year', () => {
    const spent = seasonTimeSpent(
      input({
        watches: { a: [closed('2025-01-01'), closed('2026-01-01')], b: [closed('2025-02-01')] },
      }),
    );
    expect(spent).toEqual({ minutes: 20 + 20 + 40, byYear: { '2025': 60, '2026': 20 } });
  });

  it('counts an episode watched on an unknown date once, in the total only', () => {
    expect(seasonTimeSpent(input({ watches: { a: [] } }))).toEqual({ minutes: 20, byYear: {} });
  });

  it('places the undated episodes of a season with a finish date in its finish year', () => {
    expect(
      seasonTimeSpent(
        input({ watches: { a: [closed('2025-12-30')], b: [] }, finishedAt: '2026-01-02' }),
      ),
    ).toEqual({ minutes: 60, byYear: { '2025': 20, '2026': 40 } });
  });

  it('gives an episode without runtime the season average, then the series runtime', () => {
    expect(seasonTimeSpent(input({ watches: { c: [] } }))?.minutes).toBe(30);
    expect(
      seasonTimeSpent(
        input({ episodes: [{ key: 'c', runtime: null }], watches: { c: [] }, seriesRuntime: 45 }),
      )?.minutes,
    ).toBe(45);
    expect(
      seasonTimeSpent(input({ episodes: [{ key: 'c', runtime: null }], watches: { c: [] } })),
    ).toBeNull();
  });

  it('leaves out skipped episodes and keys that are not in the catalog', () => {
    const spent = seasonTimeSpent(
      input({ watches: { a: [], b: [], zzz: [] }, skipped: new Set(['b']) }),
    );
    expect(spent?.minutes).toBe(20);
  });

  it('counts a completed season that stores no watches by its watched count', () => {
    expect(seasonTimeSpent(input({ watchedCount: 3, finishedAt: '2024-05-01' }))).toEqual({
      minutes: 90,
      byYear: { '2024': 90 },
    });
  });

  it('uses the series runtime for a season without a catalog and has no data without one', () => {
    const bare = { episodes: null, watchedCount: 4, finishedAt: '2023-01-01' };
    expect(seasonTimeSpent(input({ ...bare, seriesRuntime: 25 }))).toEqual({
      minutes: 100,
      byYear: { '2023': 100 },
    });
    expect(seasonTimeSpent(input(bare))).toBeNull();
    expect(seasonTimeSpent(input({ ...bare, watchedCount: 0, seriesRuntime: 25 }))).toBeNull();
  });

  it('has no data when nothing was watched', () => {
    expect(seasonTimeSpent(input({}))).toBeNull();
  });

  it('places viewings with the given year function', () => {
    const spent = seasonTimeSpent(
      input({ watches: { a: [closed('2025-12-31')], b: [closed('2025-11-30')] } }),
      decemberForward,
    );
    expect(spent).toEqual({ minutes: 60, byYear: { '2025': 40, '2026': 20 } });
  });
});

describe('seasonEpisodeViewings', () => {
  const base: SeasonTimeInput = {
    episodes: [
      { key: 'a', runtime: 20 },
      { key: 'b', runtime: null },
    ],
    watches: {},
    skipped: new Set(),
    seriesRuntime: null,
    watchedCount: 0,
    finishedAt: null,
  };

  it('lists every viewing of each catalog episode, undated ones with a null date', () => {
    expect(
      seasonEpisodeViewings({
        ...base,
        watches: { a: [closed('2026-01-01'), closed('2026-02-01')], b: [], zzz: [] },
      }),
    ).toEqual([
      { key: 'a', date: '2026-01-01', episodes: 1, minutes: 20 },
      { key: 'a', date: '2026-02-01', episodes: 1, minutes: 20 },
      { key: 'b', date: null, episodes: 1, minutes: 20 },
    ]);
  });

  it('gives the undated episodes of a season with a finish date as one viewing on that day', () => {
    expect(
      seasonEpisodeViewings({
        ...base,
        finishedAt: '2026-04-14',
        watches: { a: [closed('2026-02-01')], b: [] },
      }),
    ).toEqual([
      { key: 'a', date: '2026-02-01', episodes: 1, minutes: 20 },
      { key: null, date: '2026-04-14', episodes: 1, minutes: 20 },
    ]);
  });

  it('skips skipped episodes', () => {
    expect(
      seasonEpisodeViewings({ ...base, watches: { a: [], b: [] }, skipped: new Set(['a', 'b']) }),
    ).toEqual([]);
  });

  it('gives the watched count of a season without a catalog on its finish day, with or without a runtime', () => {
    const bare = { ...base, episodes: null, watchedCount: 10, finishedAt: '2026-03-01' };
    expect(seasonEpisodeViewings(bare)).toEqual([
      { key: null, date: '2026-03-01', episodes: 10, minutes: null },
    ]);
    expect(seasonEpisodeViewings({ ...bare, seriesRuntime: 24 })).toEqual([
      { key: null, date: '2026-03-01', episodes: 10, minutes: 240 },
    ]);
  });
});

describe('helpers', () => {
  it('averages only known runtimes', () => {
    expect(
      averageRuntime([
        { key: 'a', runtime: 20 },
        { key: 'b', runtime: 25 },
        { key: 'c', runtime: null },
      ]),
    ).toBe(23);
    expect(
      averageRuntime([
        { key: 'a', runtime: null },
        { key: 'b', runtime: 0 },
      ]),
    ).toBeNull();
  });

  it('tallies and sums, ignoring empty parts', () => {
    expect(tallyTimeSpent([])).toBeNull();
    expect(tallyTimeSpent([{ year: '2026', minutes: 0 }])).toBeNull();
    expect(
      sumTimeSpent([
        { minutes: 10, byYear: { '2025': 10 } },
        null,
        { minutes: 5, byYear: { '2025': 2 } },
      ]),
    ).toEqual({ minutes: 15, byYear: { '2025': 12 } });
    expect(sumTimeSpent([null, null])).toBeNull();
  });
});
