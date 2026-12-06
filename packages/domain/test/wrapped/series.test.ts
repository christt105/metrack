import { describe, expect, it } from 'vitest';
import { computeWrapped, wrappedPeriodOf, type Viewing } from '../../src/index.js';
import { catalog, library, pass, season, series } from './fixtures.js';

const period = wrappedPeriodOf(2026);

function days(first: string, count: number, step = 1): string[] {
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.parse(`${first}T00:00:00Z`) + index * step * 86_400_000)
      .toISOString()
      .slice(0, 10),
  );
}

function watches(seasonNumber: number, dates: readonly string[]): Record<string, Viewing[]> {
  return Object.fromEntries(
    dates.map((date, index) => [`s${seasonNumber}e${index + 1}`, [pass(date)]]),
  );
}

describe('the binge', () => {
  it('picks the fastest aired season, not the one with the most episodes', () => {
    const summary = computeWrapped(
      library({
        series: [series(1, { title: 'Fast' }), series(2, { title: 'Long' })],
        seasons: [
          season(10, 1, { finishedAt: '2026-03-02' }),
          season(20, 2, { finishedAt: '2026-06-30', number: 1 }),
        ],
        seasonEpisodes: [catalog(10, 6, '2010-01-01'), catalog(20, 20, '2010-01-01')],
        episodeWatches: [
          { seriesId: 1, watched: watches(1, days('2026-03-01', 6, 0.5)), skipped: [] },
          { seriesId: 2, watched: watches(1, days('2026-01-01', 20, 5)), skipped: [] },
        ],
      }),
      period,
    );
    expect(summary.series.binge).toMatchObject({
      item: { kind: 'season', id: 10, title: 'Fast', seasonNumber: 1 },
      reason: 'pace',
      episodes: 6,
      start: '2026-03-01',
      end: '2026-03-03',
      days: 3,
      perDay: 2,
    });
    expect(summary.series.mostEpisodes.map((entry) => [entry.item.title, entry.episodes])).toEqual([
      ['Long', 20],
      ['Fast', 6],
    ]);
  });

  it('leaves out seasons still airing, without a catalog or with too few episodes, and falls back to the most episodes', () => {
    const summary = computeWrapped(
      library({
        series: [series(1), series(2), series(3, { episodeRuntime: 20 })],
        seasons: [
          season(10, 1, { finishedAt: '2026-04-01' }),
          season(20, 2, { finishedAt: '2026-01-03' }),
          season(30, 3, { finishedAt: '2026-05-01', startedAt: '2026-04-29', watchedCount: 12 }),
        ],
        seasonEpisodes: [catalog(10, 8, '2026-01-01'), catalog(20, 3, '2010-01-01')],
        episodeWatches: [
          { seriesId: 1, watched: watches(1, days('2026-01-02', 8, 7)), skipped: [] },
          { seriesId: 2, watched: watches(1, days('2026-01-01', 3)), skipped: [] },
        ],
      }),
      period,
    );
    expect(summary.series.binge).toMatchObject({
      item: { id: 30 },
      reason: 'episodes',
      episodes: 12,
      start: '2026-04-29',
      end: '2026-05-01',
      days: 3,
      perDay: 4,
    });
  });

  it('measures the pace only over episodes with their own date', () => {
    const summary = computeWrapped(
      library({
        series: [series(1, { title: 'Partial' }), series(2, { title: 'Steady' })],
        seasons: [
          season(10, 1, { finishedAt: '2026-06-12', startedAt: '2026-06-01' }),
          season(20, 2, { finishedAt: '2026-03-04', number: 1 }),
        ],
        seasonEpisodes: [catalog(10, 6, '2010-01-01'), catalog(20, 4, '2010-01-01')],
        episodeWatches: [
          {
            seriesId: 1,
            watched: {
              s1e1: [pass('2026-06-12')],
              s1e2: [],
              s1e3: [],
              s1e4: [],
              s1e5: [],
              s1e6: [],
            },
            skipped: [],
          },
          { seriesId: 2, watched: watches(1, days('2026-03-01', 4)), skipped: [] },
        ],
      }),
      period,
    );
    expect(summary.series.binge).toMatchObject({
      item: { id: 20, title: 'Steady' },
      reason: 'pace',
      episodes: 4,
      days: 4,
      perDay: 1,
    });
    expect(summary.series.mostEpisodes.map((entry) => [entry.item.title, entry.episodes])).toEqual([
      ['Partial', 6],
      ['Steady', 4],
    ]);
  });

  it('has no pace for a season without a start date', () => {
    const summary = computeWrapped(
      library({
        series: [series(1)],
        seasons: [season(10, 1, { finishedAt: '2026-05-01', watchedCount: 12 })],
      }),
      period,
    );
    expect(summary.series.binge).toMatchObject({ reason: 'episodes', start: null, perDay: null });
  });

  it('is null without episodes', () => {
    expect(computeWrapped(library(), period).series).toEqual({
      binge: null,
      keptUp: null,
      mostEpisodes: [],
    });
  });
});

describe('kept up', () => {
  it('picks the airing season watched closest to each air date', () => {
    const summary = computeWrapped(
      library({
        series: [series(1), series(2)],
        seasons: [season(10, 1), season(20, 2)],
        seasonEpisodes: [catalog(10, 6, '2026-01-01'), catalog(20, 6, '2026-01-01')],
        episodeWatches: [
          { seriesId: 1, watched: watches(1, days('2026-01-02', 5, 7)), skipped: [] },
          { seriesId: 2, watched: watches(1, days('2026-01-04', 5, 7)), skipped: [] },
        ],
      }),
      period,
    );
    expect(summary.series.keptUp).toEqual({
      item: expect.objectContaining({ id: 10 }),
      episodes: 5,
      meanDays: 1,
    });
  });

  it('needs enough episodes with an air date', () => {
    const summary = computeWrapped(
      library({
        series: [series(1)],
        seasons: [season(10, 1)],
        seasonEpisodes: [catalog(10, 6, '2026-01-01')],
        episodeWatches: [
          { seriesId: 1, watched: watches(1, days('2026-01-02', 3, 7)), skipped: [] },
        ],
      }),
      period,
    );
    expect(summary.series.keptUp).toBeNull();
  });
});

describe('a season pass with a start after its finish', () => {
  it('has no pace', () => {
    const summary = computeWrapped(
      library({
        series: [series(1)],
        seasons: [
          season(10, 1, { finishedAt: '2026-05-01', startedAt: '2026-06-01', watchedCount: 12 }),
        ],
      }),
      period,
    );
    expect(summary.series.binge).toMatchObject({ reason: 'episodes', start: null, perDay: null });
  });
});
