import type {
  Book,
  Episode,
  Movie,
  Season,
  SeasonEpisodes,
  Series,
  Videogame,
  Viewing,
  WrappedInput,
} from '../../src/index.js';

const tracking = {
  status: 'completed' as const,
  startedAt: null,
  finishedAt: null,
  rating: null,
  review: null,
  rewatches: [] as Viewing[],
  pendingReview: false,
};

export const pass = (finishedAt: string, startedAt: string | null = null): Viewing => ({
  startedAt,
  finishedAt,
});

export function movie(id: number, overrides: Partial<Movie> = {}): Movie {
  return {
    ...tracking,
    id,
    tmdbId: null,
    jellyfinId: null,
    title: `Movie ${id}`,
    originalTitle: null,
    originalLanguage: null,
    animeOverride: null,
    releaseDate: null,
    overview: null,
    genres: [],
    cast: [],
    director: null,
    runtime: 100,
    follow: false,
    note: null,
    slug: null,
    tags: [],
    cover: `/api/images/movie${id}`,
    banner: null,
    ...overrides,
  };
}

export function series(id: number, overrides: Partial<Series> = {}): Series {
  return {
    id,
    tmdbId: null,
    tvdbId: null,
    tmdbEpisodeGroup: null,
    jellyfinId: null,
    title: `Series ${id}`,
    originalTitle: null,
    originalLanguage: null,
    animeOverride: null,
    firstAirDate: null,
    overview: null,
    genres: [],
    cast: [],
    follow: false,
    note: null,
    slug: null,
    tags: [],
    review: null,
    episodeRuntime: null,
    nextEpisode: null,
    nextEpisodeCheckedAt: null,
    cover: `/api/images/series${id}`,
    banner: null,
    ...overrides,
  };
}

export function season(id: number, seriesId: number, overrides: Partial<Season> = {}): Season {
  return {
    ...tracking,
    id,
    seriesId,
    number: 1,
    tmdbSeasonNumber: 1,
    jellyfinId: null,
    title: null,
    overview: null,
    firstAirDate: null,
    episodeCount: null,
    watchedCount: 0,
    skippedCount: 0,
    slug: null,
    tags: [],
    wantsRewatch: false,
    cover: null,
    banner: null,
    ...overrides,
  };
}

export function game(id: number, overrides: Partial<Videogame> = {}): Videogame {
  return {
    ...tracking,
    status: 'in_progress',
    id,
    igdbId: null,
    steamAppId: null,
    steamGridDbId: null,
    gameType: null,
    parentIgdbId: null,
    parentId: null,
    title: `Game ${id}`,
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
    slug: null,
    tags: [],
    cover: `/api/images/game${id}`,
    banner: null,
    ...overrides,
  };
}

export function book(id: number, overrides: Partial<Book> = {}): Book {
  return {
    ...tracking,
    id,
    openLibraryId: null,
    isbn: null,
    title: `Book ${id}`,
    authors: [],
    publisher: null,
    pageCount: null,
    releaseDate: null,
    overview: null,
    genres: [],
    cover: `/api/images/book${id}`,
    note: null,
    timeSpentMinutes: null,
    slug: null,
    tags: [],
    ...overrides,
  };
}

/** A catalog of `count` episodes keyed `s<season>e<n>`, aired one a week from `firstAir`, with `runtime` minutes each. */
export function catalog(
  seasonId: number,
  count: number,
  firstAir: string | null,
  runtime: number | null = 24,
): SeasonEpisodes {
  const episodes: Episode[] = Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    title: null,
    airDate:
      firstAir === null
        ? null
        : new Date(Date.parse(`${firstAir}T00:00:00Z`) + index * 7 * 86_400_000)
            .toISOString()
            .slice(0, 10),
    runtime,
    tmdbId: null,
    overview: null,
    stillPath: null,
  }));
  return { seasonId, episodes, source: 'tmdb', fetchedAt: '2026-01-01T00:00:00Z', complete: true };
}

export function library(overrides: Partial<WrappedInput> = {}): WrappedInput {
  return {
    movies: [],
    series: [],
    seasons: [],
    videogames: [],
    books: [],
    seasonEpisodes: [],
    episodeWatches: [],
    playtime: [],
    timeEntries: [],
    ...overrides,
  };
}
