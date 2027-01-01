import { describe, expect, it } from 'vitest';
import {
  mergeArchivedLibrary,
  planSync,
  withArchivedItems,
  type ArchivedLibrary,
  type LibraryEpisode,
  type LibraryMovie,
  type LibrarySeries,
  type Movie,
  type PlayRecord,
  type Season,
  type Series,
  type SeriesIndex,
  type SyncState,
} from '../src/index.js';

const TODAY = '2026-11-17';
const NOW = '2026-11-17T12:00:00Z';

function series(over: Partial<Series> = {}): Series {
  return {
    id: 1,
    tmdbId: 30991,
    tvdbId: null,
    tmdbEpisodeGroup: null,
    jellyfinId: null,
    title: 'Cowboy Bebop',
    originalTitle: 'カウボーイビバップ',
    originalLanguage: null,
    animeOverride: null,
    firstAirDate: '1998-04-03',
    overview: null,
    genres: [],
    cast: [],
    follow: false,
    note: null,
    slug: null,
    tags: [],
    review: null,
    nextEpisode: null,
    nextEpisodeCheckedAt: null,
    episodeRuntime: null,
    cover: null,
    banner: null,
    ...over,
  };
}

function season(over: Partial<Season> = {}): Season {
  return {
    id: 11,
    seriesId: 1,
    number: 1,
    tmdbSeasonNumber: 1,
    jellyfinId: null,
    title: null,
    overview: null,
    firstAirDate: '1998-04-03',
    episodeCount: 3,
    watchedCount: 3,
    skippedCount: 0,
    wantsRewatch: false,
    slug: null,
    tags: [],
    cover: null,
    banner: null,
    status: 'completed',
    startedAt: null,
    finishedAt: '2026-04-14',
    rating: 9,
    review: null,
    rewatches: [],
    pendingReview: false,
    ...over,
  };
}

function movie(over: Partial<Movie> = {}): Movie {
  return {
    id: 52,
    tmdbId: 546121,
    jellyfinId: null,
    title: 'Mamá te quiere',
    originalTitle: 'Run',
    originalLanguage: null,
    animeOverride: null,
    releaseDate: '2020-11-20',
    overview: null,
    genres: [],
    cast: [],
    director: null,
    runtime: null,
    follow: false,
    note: null,
    slug: null,
    tags: [],
    cover: null,
    banner: null,
    status: 'planned',
    startedAt: null,
    finishedAt: null,
    rating: null,
    review: null,
    rewatches: [],
    pendingReview: false,
    ...over,
  };
}

function archivedEpisode(
  number: number,
  airDate: string | null,
  over: Partial<LibraryEpisode> = {},
): LibraryEpisode {
  return {
    jellyfinId: `old${number}`,
    number,
    name: `Episode ${number}`,
    airDate,
    runtimeSeconds: 1500,
    available: false,
    tvdbId: null,
    tmdbId: null,
    archived: true,
    ...over,
  };
}

function archivedSeries(over: Partial<LibrarySeries> = {}): LibrarySeries {
  return {
    jellyfinId: 'ja',
    title: 'Cowboy Bebop',
    year: 1998,
    tmdbId: null,
    tvdbId: null,
    seasons: [
      {
        jellyfinId: 'ja1',
        number: 1,
        title: 'Temporada 1',
        episodes: [
          archivedEpisode(1, '1998-04-03'),
          archivedEpisode(2, '1998-04-10'),
          archivedEpisode(3, '1998-04-17'),
        ],
      },
    ],
    ...over,
  };
}

/** TMDB orders the season differently from the library: the library's first episode is TMDB's second. */
function index(): SeriesIndex {
  return {
    tmdbId: 30991,
    name: 'Cowboy Bebop',
    foreignEpisodes: {},
    episodeIds: {},
    seasons: [{ number: 1, title: null, firstAirDate: '1998-04-03' }],
    episodes: [
      { tmdbId: 501, seasonNumber: 1, number: 1, airDate: '1998-10-23' },
      { tmdbId: 502, seasonNumber: 1, number: 2, airDate: '1998-04-03' },
      { tmdbId: 503, seasonNumber: 1, number: 3, airDate: '1998-04-10' },
    ],
  };
}

function play(itemId: string, day: string, seconds = 1500, title = 'Cowboy Bebop'): PlayRecord {
  return { itemId, title, playedAt: `${day}T20:00:00Z`, watchedSeconds: seconds };
}

const STATE: SyncState = {
  movies: [],
  series: [series()],
  seasons: [season()],
  unlinked: [],
  watches: [],
};

function run(options: {
  plays: PlayRecord[];
  companionPlays?: PlayRecord[];
  archived?: ArchivedLibrary;
  state?: SyncState;
  live?: { movies: LibraryMovie[]; series: LibrarySeries[] };
  indexed?: string;
}) {
  const live = options.live ?? { movies: [], series: [] };
  const input = withArchivedItems(
    {
      movies: live.movies,
      series: live.series,
      plays: options.plays,
      ...(options.companionPlays ? { companionPlays: options.companionPlays } : {}),
      state: options.state ?? STATE,
      today: TODAY,
      now: NOW,
      timeZone: 'UTC',
    },
    options.archived ?? { movies: [], series: [archivedSeries()] },
  );
  return planSync({ ...input, indexes: new Map([[options.indexed ?? 'ja', index()]]) });
}

describe('playback of episodes deleted from the library', () => {
  it('dates the episodes of a season completed by hand without lowering its count or moving its finish', () => {
    const plan = run({
      plays: [play('old1', '2026-04-12'), play('old2', '2026-04-13')],
    });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.unlinked).toEqual([]);
    expect(plan.series).toHaveLength(1);
    const [change] = plan.series;
    expect(change).toMatchObject({ seriesId: 1, jellyfinId: 'ja', tmdbId: 30991 });
    expect(change?.watches).toEqual({
      '501': [],
      '502': [{ startedAt: '2026-04-12', finishedAt: '2026-04-12' }],
      '503': [{ startedAt: '2026-04-13', finishedAt: '2026-04-13' }],
    });
    expect(change?.seasons).toHaveLength(1);
    expect(change?.seasons[0]).toMatchObject({
      seasonId: 11,
      number: 1,
      status: 'completed',
      startedAt: null,
      finishedAt: '2026-04-14',
      watchedEpisodes: 3,
      episodeCount: 3,
      completes: false,
    });
  });

  it('holds the archived playback to the watched threshold of its own runtime', () => {
    const plan = run({ plays: [play('old1', '2026-04-12', 1300)] });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.series).toEqual([]);
  });

  it('dates an archived episode watched in several sittings on the day with the most playback', () => {
    const plan = run({
      plays: [play('old1', '2026-04-12', 600), play('old1', '2026-04-13', 800)],
    });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.series[0]?.watches).toEqual({
      '501': [],
      '502': [{ startedAt: '2026-04-13', finishedAt: '2026-04-13' }],
      '503': [],
    });
  });

  it('ignores an archived episode whose sittings add up to less than the watched threshold', () => {
    const plan = run({
      plays: [play('old1', '2026-04-12', 600), play('old1', '2026-04-13', 700)],
    });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.series).toEqual([]);
  });

  it('never adds up plays more than a week apart', () => {
    const plan = run({
      plays: [play('old1', '2026-04-01', 750), play('old1', '2026-04-09', 700)],
    });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.series).toEqual([]);
    const sittings = run({
      plays: [play('old1', '2026-04-01', 750), play('old1', '2026-04-08', 700)],
    });
    expect(sittings.series[0]?.watches?.['502']).toEqual([
      { startedAt: '2026-04-01', finishedAt: '2026-04-01' },
    ]);
  });

  it('dates a viewing in several sittings on the day with the most playback of that run', () => {
    const plan = run({
      plays: [
        play('old1', '2026-01-10', 1000),
        play('old1', '2026-04-01', 700),
        play('old1', '2026-04-03', 650),
      ],
    });
    expect(plan.series[0]?.watches?.['502']).toEqual([
      { startedAt: '2026-04-01', finishedAt: '2026-04-01' },
    ]);
  });

  it('adds no viewing to an archived episode already watched in one day', () => {
    const plays = [
      play('old1', '2026-04-10', 1450),
      play('old1', '2026-04-12', 700),
      play('old1', '2026-04-13', 700),
      play('old1', '2026-05-20', 800),
      play('old1', '2026-05-22', 700),
    ];
    const plan = run({ plays });
    expect(plan.series[0]?.watches?.['502']).toEqual([
      { startedAt: '2026-04-10', finishedAt: '2026-04-10' },
    ]);
    expect(plan).toEqual(run({ plays: [play('old1', '2026-04-10', 1450)] }));
  });

  it('leaves out archived episodes without a runtime, so their playback stays unmatched', () => {
    const noRuntime = archivedSeries();
    noRuntime.seasons[0]!.episodes[0] = archivedEpisode(1, '1998-04-03', { runtimeSeconds: null });
    const plan = run({
      plays: [play('old1', '2026-04-12', 6)],
      archived: { movies: [], series: [noRuntime] },
    });
    expect(plan.ignoredPlays).toBe(1);
    expect(plan.series).toEqual([]);
  });

  it('never creates a title or fills the unlinked inbox from an archived title nothing stored matches', () => {
    const plan = run({
      plays: [play('old1', '2026-04-12', 1500, 'Dorohedoro')],
      archived: { movies: [], series: [archivedSeries({ title: 'Dorohedoro', year: 2020 })] },
    });
    expect(plan).toMatchObject({
      series: [],
      unlinked: [],
      ignoredPlays: 1,
      unmatchedTitles: [{ title: 'Dorohedoro', plays: 1 }],
    });
  });

  it('pairs by title only when exactly one stored series has it and the years agree', () => {
    const plays = [play('old1', '2026-04-12')];
    const twice: SyncState = {
      ...STATE,
      series: [series(), series({ id: 2, tmdbId: 1, firstAirDate: '1999-01-01' })],
    };
    expect(run({ plays, state: twice }).ignoredPlays).toBe(1);
    const otherYear = archivedSeries({ year: 2021 });
    expect(run({ plays, archived: { movies: [], series: [otherYear] } }).ignoredPlays).toBe(1);
    const accents = archivedSeries({ title: 'COWBOY bébop!', year: null });
    expect(run({ plays, archived: { movies: [], series: [accents] } }).ignoredPlays).toBe(0);
  });

  it('pairs by the stored Jellyfin id before the title', () => {
    const state: SyncState = {
      ...STATE,
      series: [series({ jellyfinId: 'ja', title: 'Something else' })],
    };
    const plan = run({ plays: [play('old1', '2026-04-12')], state });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.series[0]?.watches?.['502']).toEqual([
      { startedAt: '2026-04-12', finishedAt: '2026-04-12' },
    ]);
  });

  it('keeps the Jellyfin id the stored series has', () => {
    const state: SyncState = { ...STATE, series: [series({ jellyfinId: 'gone' })] };
    const plan = run({ plays: [play('old1', '2026-04-12')], state });
    expect(plan.series[0]?.jellyfinId).toBe('gone');
  });

  it('joins the library series that is the same stored series, so the series changes once', () => {
    const live: LibrarySeries = {
      jellyfinId: 'jl',
      title: 'Cowboy Bebop',
      year: 1998,
      tmdbId: 30991,
      tvdbId: null,
      seasons: [
        {
          jellyfinId: 'jl1',
          number: 1,
          title: null,
          episodes: [
            {
              jellyfinId: 'new1',
              number: 1,
              airDate: '1998-04-03',
              runtimeSeconds: 1500,
              available: false,
              tmdbId: 502,
            },
          ],
        },
      ],
    };
    const plan = run({
      plays: [play('old1', '2026-04-12'), play('old2', '2026-04-13')],
      live: { movies: [], series: [live] },
      indexed: 'jl',
    });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.series).toHaveLength(1);
    expect(plan.series[0]?.jellyfinId).toBe('jl');
    expect(plan.series[0]?.watches).toMatchObject({
      '502': [{ startedAt: '2026-04-12', finishedAt: '2026-04-12' }],
      '503': [{ startedAt: '2026-04-13', finishedAt: '2026-04-13' }],
    });
  });

  it('adds an archived season the library series lacks and keeps the library episode of the same number', () => {
    const live: LibrarySeries = {
      jellyfinId: 'ja',
      title: 'Cowboy Bebop',
      year: 1998,
      tmdbId: 30991,
      tvdbId: null,
      seasons: [{ jellyfinId: 'ja2', number: 2, title: null, episodes: [] }],
    };
    const library = mergeArchivedLibrary(
      { movies: [], series: [live] },
      {
        movies: [],
        series: [archivedSeries()],
      },
      STATE,
    );
    expect(library.series).toHaveLength(1);
    expect(library.series[0]?.seasons.map((s) => [s.number, s.episodes.length])).toEqual([
      [2, 0],
      [1, 3],
    ]);
    const again = mergeArchivedLibrary(library, { movies: [], series: [archivedSeries()] }, STATE);
    const first = again.series[0]?.seasons[1]?.episodes[0];
    expect(again.series[0]?.seasons[1]?.episodes).toHaveLength(3);
    expect(first).toMatchObject({ jellyfinId: 'old1' });
    expect(first).not.toHaveProperty('alternateIds');
  });

  it('warns about an archived episode that matches nothing, without listing it or linking the series', () => {
    const extra = archivedSeries();
    extra.seasons[0]!.episodes.push(archivedEpisode(4, null));
    const plan = run({
      plays: [play('old4', '2026-04-12')],
      archived: { movies: [], series: [extra] },
    });
    expect(plan.warnings.map((w) => w.code)).toEqual(['episode_unmatched']);
    expect(plan.series).toEqual([]);
  });
});

describe('playback of movies deleted from the library', () => {
  const archivedMovie: LibraryMovie = {
    jellyfinId: 'oldm',
    title: 'Mamá te quiere',
    year: 2020,
    tmdbId: null,
    runtimeSeconds: 5375,
  };
  const state: SyncState = { ...STATE, movies: [movie()] };

  it('completes the stored movie it pairs with by title', () => {
    const plan = run({
      plays: [play('oldm', '2026-02-06', 5000, 'Mamá te quiere')],
      archived: { movies: [archivedMovie], series: [] },
      state,
    });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.movies).toMatchObject([
      {
        movieId: 52,
        jellyfinId: 'oldm',
        tmdbId: 546121,
        action: 'complete',
        finishedAt: '2026-02-06',
      },
    ]);
  });

  it('counts for the library movie that is the same stored movie', () => {
    const live: LibraryMovie = {
      ...archivedMovie,
      jellyfinId: 'newm',
      tmdbId: 546121,
      runtimeSeconds: 6000,
    };
    const plan = run({
      plays: [play('oldm', '2026-02-06', 5000, 'Mamá te quiere')],
      archived: { movies: [archivedMovie], series: [] },
      live: { movies: [live], series: [] },
      state,
    });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.movies).toEqual([]);
    const watched = run({
      plays: [play('oldm', '2026-02-06', 5500, 'Mamá te quiere')],
      archived: { movies: [archivedMovie], series: [] },
      live: { movies: [live], series: [] },
      state,
    });
    expect(watched.movies).toMatchObject([{ jellyfinId: 'newm', action: 'complete' }]);
  });

  it('completes a movie watched in several sittings on the day with the most playback', () => {
    const plan = run({
      plays: [
        play('oldm', '2026-02-05', 1200, 'Mamá te quiere'),
        play('oldm', '2026-02-06', 2400, 'Mamá te quiere'),
        play('oldm', '2026-02-07', 1300, 'Mamá te quiere'),
      ],
      archived: { movies: [archivedMovie], series: [] },
      state,
    });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.movies).toMatchObject([
      { movieId: 52, action: 'complete', startedAt: '2026-02-06', finishedAt: '2026-02-06' },
    ]);
  });

  it('leaves a movie whose sittings add up to less than the watched threshold untouched', () => {
    const plan = run({
      plays: [
        play('oldm', '2026-02-05', 2400, 'Mamá te quiere'),
        play('oldm', '2026-02-06', 2400, 'Mamá te quiere'),
      ],
      archived: { movies: [archivedMovie], series: [] },
      state,
    });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.movies).toEqual([]);
  });

  it('never marks a library movie as played from the sittings of its deleted copy', () => {
    const live: LibraryMovie = {
      ...archivedMovie,
      jellyfinId: 'newm',
      tmdbId: 546121,
      runtimeSeconds: 6000,
    };
    const plan = run({
      plays: [
        play('oldm', '2026-02-05', 2600, 'Mamá te quiere'),
        play('oldm', '2026-02-06', 2600, 'Mamá te quiere'),
      ],
      archived: { movies: [archivedMovie], series: [] },
      live: { movies: [live], series: [] },
      state,
    });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.movies).toEqual([]);
  });

  it('leaves out a stored-only archived movie without a runtime', () => {
    const plan = run({
      plays: [play('oldm', '2026-02-06', 6, 'Mamá te quiere')],
      archived: { movies: [{ ...archivedMovie, runtimeSeconds: null }], series: [] },
      state,
    });
    expect(plan.ignoredPlays).toBe(1);
    expect(plan.movies).toEqual([]);
  });

  it('never dates a movie marked as played from a short play of its deleted copy', () => {
    const newCopy: LibraryMovie = {
      jellyfinId: 'newm',
      title: 'Spider-Man 3',
      year: 2007,
      tmdbId: 559,
      runtimeSeconds: 8352,
      played: true,
      playedAt: '2026-10-11T10:00:00Z',
    };
    const stored: SyncState = {
      ...STATE,
      movies: [
        movie({
          id: 63,
          tmdbId: 559,
          title: 'Spider-Man 3',
          releaseDate: '2007-05-01',
          status: 'completed',
        }),
      ],
    };
    for (const runtimeSeconds of [null, 8352]) {
      const plan = run({
        plays: [play('oldm', '2026-10-10', 6, 'The Spider-Man')],
        companionPlays: [],
        archived: {
          movies: [{ ...newCopy, jellyfinId: 'oldm', tmdbId: null, played: false, runtimeSeconds }],
          series: [],
        },
        live: { movies: [newCopy], series: [] },
        state: stored,
      });
      expect(plan.movies).toEqual([]);
      expect(plan.ignoredPlays).toBe(0);
      expect(plan.handMarked).toEqual({ dated: 0, undated: 1 });
    }
  });

  it('lets a companion date a movie marked as played when the deleted copy only has a short play', () => {
    const newCopy: LibraryMovie = {
      jellyfinId: 'newm',
      title: 'Mamá te quiere',
      year: 2020,
      tmdbId: 546121,
      runtimeSeconds: 5375,
      played: true,
      playedAt: '2026-02-07T10:00:00Z',
    };
    const plan = run({
      plays: [play('oldm', '2026-02-06', 60, 'Mamá te quiere')],
      companionPlays: [play('newm', '2026-02-06', 5375, 'Mamá te quiere')],
      archived: { movies: [archivedMovie], series: [] },
      live: { movies: [newCopy], series: [] },
      state,
    });
    expect(plan.handMarked).toEqual({ dated: 1, undated: 0 });
    expect(plan.movies).toMatchObject([
      { jellyfinId: 'newm', action: 'complete', finishedAt: '2026-02-06' },
    ]);
  });
});

describe('short plays of deleted episodes', () => {
  it('never date an episode marked as played, nor an archived one', () => {
    const live: LibrarySeries = {
      jellyfinId: 'ja',
      title: 'Cowboy Bebop',
      year: 1998,
      tmdbId: 30991,
      tvdbId: null,
      seasons: [
        {
          jellyfinId: 'jl1',
          number: 1,
          title: null,
          episodes: [
            {
              jellyfinId: 'new1',
              number: 1,
              airDate: '1998-04-03',
              runtimeSeconds: 1500,
              available: true,
              tmdbId: 502,
              played: true,
              playedAt: '2026-04-15T10:00:00Z',
            },
          ],
        },
      ],
    };
    const plan = run({
      plays: [play('old1', '2026-04-14', 42), play('old3', '2026-04-14', 42)],
      live: { movies: [], series: [live] },
    });
    expect(plan.ignoredPlays).toBe(0);
    expect(plan.series).toEqual([]);
  });
});
