import { describe, expect, it } from 'vitest';
import {
  planImportedWatches,
  previewSeriesImport,
  type EpisodeWatches,
  type OrderedEpisode,
  type SeasonTracking,
  type SeriesSeasonInput,
} from '../src/index.js';

const TODAY = '2026-06-01';
const UNDATED = { startedAt: null, finishedAt: null, rating: null };
const PLANNED: SeasonTracking = {
  status: 'planned',
  startedAt: null,
  finishedAt: null,
  rewatches: [],
  wantsRewatch: false,
};

function season(tracking: Partial<SeasonTracking> = {}, ids = [1, 2, 3]): SeriesSeasonInput {
  return {
    seasonId: 7,
    tracking: { ...PLANNED, ...tracking },
    watchedCount: 0,
    skippedCount: 0,
    episodes: ids.map((id) => ({ key: String(id), airDate: '2020-01-01' })),
  };
}

function plan(
  seasons: SeriesSeasonInput[],
  incoming: Record<string, string | null>,
  watches: EpisodeWatches = {},
  skipped: string[] = [],
) {
  return planImportedWatches({
    seasons,
    watches,
    skipped,
    incoming: new Map(Object.entries(incoming)),
    today: TODAY,
  });
}

const on = (day: string) => [{ startedAt: day, finishedAt: day }];

describe('planImportedWatches', () => {
  it('completes a season with every episode and dates it by the first and last watch', () => {
    const result = plan([season()], { 1: '2024-01-01', 2: '2024-01-03', 3: '2024-01-02' });
    expect(result.added).toHaveLength(3);
    expect(result.watches).toEqual({
      1: on('2024-01-01'),
      2: on('2024-01-03'),
      3: on('2024-01-02'),
    });
    expect(result.updates).toHaveLength(1);
    expect(result.updates[0]?.tracking).toMatchObject({
      status: 'completed',
      startedAt: '2024-01-01',
      finishedAt: '2024-01-03',
    });
  });

  it('leaves a season with episodes missing in progress', () => {
    const result = plan([season()], { 1: '2024-01-01' });
    expect(result.updates[0]?.tracking).toMatchObject({
      status: 'in_progress',
      startedAt: '2024-01-01',
      finishedAt: null,
    });
  });

  it('adds nothing the second time', () => {
    const incoming = { 1: '2024-01-01', 2: '2024-01-03' };
    const first = plan([season()], incoming);
    const tracking = first.updates[0]?.tracking ?? {};
    const second = plan([season(tracking)], incoming, first.watches);
    expect(second.added).toEqual([]);
    expect(second.updates).toEqual([]);
    expect(second.watches).toEqual(first.watches);
  });

  it('keeps the dates of episodes already watched and what was skipped', () => {
    const result = plan(
      [season({ status: 'in_progress', startedAt: '2023-05-05' })],
      { 1: '2024-01-01', 2: '2024-01-02', 3: '2024-01-03' },
      { 1: on('2023-05-05') },
      ['2'],
    );
    expect(result.added).toEqual(['3']);
    expect(result.watches).toEqual({ 1: on('2023-05-05'), 3: on('2024-01-03') });
    expect(result.updates[0]?.tracking.startedAt).toBe('2023-05-05');
  });

  it('leaves alone a season completed without its episodes', () => {
    const settled = season({ status: 'completed', startedAt: null, finishedAt: '2022-02-02' });
    expect(plan([settled], { 1: '2024-01-01' })).toMatchObject({ added: [], updates: [] });
  });

  it.each(['paused', 'dropped'] as const)('keeps a %s season as it is', (status) => {
    const own = season({ status, startedAt: '2023-01-01' });
    const result = plan([own], { 1: '2024-01-01', 2: '2024-01-02', 3: '2024-01-03' });
    expect(result.added).toHaveLength(3);
    expect(result.updates[0]).toMatchObject({
      completes: false,
      tracking: { status, startedAt: '2023-01-01' },
    });
  });

  it('records a watch with no day', () => {
    const result = plan([season()], { 1: null });
    expect(result.watches).toEqual({ 1: [] });
    expect(result.added).toEqual(['1']);
  });
});

describe('previewSeriesImport', () => {
  const episodes: OrderedEpisode[] = [1, 2, 3].map((id) => ({
    tmdbId: id,
    seasonNumber: id === 3 ? 2 : 1,
    number: id === 3 ? 1 : id,
    airDate: '2020-01-01',
  }));
  const placed = episodes.map((episode) => ({ episode, watchedOn: '2024-01-01' }));

  it('shows every season of a new series', () => {
    const preview = previewSeriesImport(placed, episodes, null, TODAY);
    expect(preview).toMatchObject({ added: 3, known: 0 });
    expect(preview.seasons).toEqual([
      { number: 1, status: 'completed', added: 2 },
      { number: 2, status: 'completed', added: 1 },
    ]);
    expect(preview.watches[0]).toEqual({
      number: 1,
      episodes: [
        { tmdbId: 1, watchedOn: '2024-01-01' },
        { tmdbId: 2, watchedOn: '2024-01-01' },
      ],
    });
  });

  it('leaves out what the library has, also under the number the user gave a season', () => {
    const library = {
      seasons: [
        { number: 1, ownNumber: 5, status: 'in_progress' as const, ...UNDATED },
        { number: 2, ownNumber: 2, status: 'completed' as const, ...UNDATED },
      ],
      recorded: ['s5e1'],
      skipped: [],
    };
    const preview = previewSeriesImport(placed, episodes, library, TODAY);
    expect(preview).toMatchObject({ added: 1, known: 2 });
    expect(preview.watches).toEqual([
      { number: 1, episodes: [{ tmdbId: 2, watchedOn: '2024-01-01' }] },
    ]);
  });
});
