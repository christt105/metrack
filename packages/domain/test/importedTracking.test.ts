import { describe, expect, it } from 'vitest';
import {
  planImportedMovie,
  planImportedWatches,
  previewSeriesImport,
  type EpisodeWatches,
  type ImportedTracking,
  type ImportMovieLibrary,
  type OrderedEpisode,
  type SeasonTracking,
} from '../src/index.js';

const TODAY = '2026-06-01';
const DONE: ImportedTracking = {
  status: 'completed',
  startedOn: '2024-01-01',
  finishedOn: '2024-02-01',
  rating: 6,
};
const NONE: SeasonTracking = {
  status: 'planned',
  startedAt: null,
  finishedAt: null,
  rewatches: [],
  wantsRewatch: false,
};

function plan(
  imported: Partial<ImportedTracking>,
  watched: number[],
  stored: Partial<SeasonTracking> = {},
  { rating = null, watches = {} }: { rating?: number | null; watches?: EpisodeWatches } = {},
) {
  return planImportedWatches({
    seasons: [
      {
        seasonId: 7,
        tracking: { ...NONE, ...stored },
        watchedCount: 0,
        skippedCount: 0,
        episodes: [1, 2, 3].map((id) => ({ key: String(id), airDate: '2020-01-01' })),
      },
    ],
    watches,
    skipped: [],
    incoming: new Map(watched.map((id) => [String(id), null])),
    tracking: new Map([[7, { ...DONE, ...imported }]]),
    ratings: new Map([[7, rating]]),
    today: TODAY,
  });
}
const left = (result: ReturnType<typeof plan>) => {
  const [update] = result.updates;
  if (!update) return null;
  const { status, startedAt, finishedAt } = update.tracking;
  return { status, startedAt, finishedAt, rating: update.rating };
};

describe('planImportedWatches with what a history says of the season', () => {
  it('dates and rates a season with every episode watched', () => {
    expect(left(plan({}, [1, 2, 3]))).toEqual({
      status: 'completed',
      startedAt: '2024-01-01',
      finishedAt: '2024-02-01',
      rating: 6,
    });
  });

  it('does not call completed a season with episodes missing', () => {
    expect(left(plan({}, [1, 2]))).toMatchObject({ status: 'in_progress', finishedAt: null });
  });

  it.each(['paused', 'dropped', 'in_progress'] as const)('leaves a new season %s', (status) => {
    expect(left(plan({ status }, [1]))?.status).toBe(status);
    expect(left(plan({ status }, []))?.status).toBe(status);
  });

  it('keeps a planned season without dates', () => {
    expect(plan({ status: 'planned', rating: null }, []).updates).toEqual([]);
    expect(left(plan({ status: 'planned' }, []))).toEqual({ ...DATELESS, rating: 6 });
  });
  const DATELESS = { status: 'planned', startedAt: null, finishedAt: null };

  it('never changes the status, dates or rating the user has', () => {
    const own = { status: 'paused', startedAt: '2022-02-02', finishedAt: null } as const;
    expect(plan({}, [], own, { rating: 3 }).updates).toEqual([]);
    expect(left(plan({}, [], own))).toEqual({ ...own, rating: 6 });
  });

  it('fills in the dates of a season completed without its episodes', () => {
    const result = plan({}, [1, 2, 3], { status: 'completed', finishedAt: '2023-03-03' });
    expect(result.added).toEqual([]);
    expect(left(result)).toMatchObject({ startedAt: null, finishedAt: '2023-03-03' });
  });

  it.each([
    [{}, [1, 2, 3]],
    [{}, [1]],
    [{ status: 'dropped' as const }, [1]],
    [{ status: 'paused' as const }, []],
  ])('changes nothing the second time for %o', (imported, watched) => {
    const first = plan(imported, watched);
    const update = first.updates[0]!;
    const again = plan(imported, watched, update.tracking, {
      rating: update.rating ?? null,
      watches: first.watches,
    });
    expect(again).toMatchObject({ added: [], updates: [] });
  });
});

describe('previewSeriesImport with what a history says of each season', () => {
  const episodes: OrderedEpisode[] = [1, 2].map((id) => ({
    tmdbId: id,
    seasonNumber: id,
    number: 1,
    airDate: '2020-01-01',
  }));
  const planned = { status: 'planned', startedOn: null, finishedOn: null, rating: null } as const;

  it('shows the seasons that only get a status, and sends it', () => {
    const tracking = new Map<number, ImportedTracking>([
      [1, DONE],
      [2, planned],
    ]);
    const placed = [{ episode: episodes[0]!, watchedOn: null }];
    const preview = previewSeriesImport(placed, episodes, null, TODAY, tracking);
    expect(preview.seasons).toEqual([
      { number: 1, status: 'completed', added: 1, rating: 6 },
      { number: 2, status: 'planned', added: 0 },
    ]);
    expect(preview.watches[1]).toEqual({ number: 2, episodes: [], tracking: planned });
  });

  it('has nothing to show when the library has it all', () => {
    const season = { ownNumber: 2, startedAt: null, finishedAt: null, rating: null };
    const library = {
      seasons: [{ ...season, number: 2, status: 'planned' as const }],
      recorded: [],
      skipped: [],
    };
    const tracking = new Map([[2, planned]]);
    expect(previewSeriesImport([], [], library, TODAY, tracking).seasons).toEqual([]);
  });
});

describe('planImportedMovie', () => {
  const stored = (over: Partial<ImportMovieLibrary>): ImportMovieLibrary => ({
    status: 'planned',
    startedAt: null,
    finishedAt: null,
    rating: null,
    ...over,
  });
  const item = (over: Partial<ImportedTracking> = {}) => ({
    watchedOn: null,
    tracking: { ...DONE, ...over },
  });

  it('takes everything for a movie the library lacks or only planned', () => {
    const all = {
      status: 'completed',
      startedAt: '2024-01-01',
      finishedAt: '2024-02-01',
      rating: 6,
    };
    expect(planImportedMovie(null, item())).toEqual(all);
    expect(planImportedMovie(stored({}), item())).toEqual(all);
    expect(planImportedMovie(stored({ rating: 2 }), item())).toEqual({ ...all, rating: 2 });
  });

  it('only finishes a completed movie and only starts one that is not planned', () => {
    expect(planImportedMovie(null, item({ status: 'dropped' }))).toMatchObject({
      status: 'dropped',
      startedAt: '2024-01-01',
      finishedAt: null,
    });
    expect(planImportedMovie(null, item({ status: 'planned' }))).toMatchObject({
      status: 'planned',
      startedAt: null,
    });
  });

  it('only fills in what a movie of the user lacks', () => {
    const own = stored({ status: 'completed', finishedAt: '2023-01-01' });
    expect(planImportedMovie(own, item())).toEqual({ ...own, rating: 6 });
    expect(planImportedMovie({ ...own, rating: 1 }, item())).toBeNull();
    expect(planImportedMovie(own, { watchedOn: '2022-01-01' })).toBeNull();
  });

  it('records a plain viewing as before', () => {
    expect(planImportedMovie(null, { watchedOn: '2022-01-01' })).toEqual({
      status: 'completed',
      startedAt: '2022-01-01',
      finishedAt: '2022-01-01',
      rating: null,
    });
  });
});
