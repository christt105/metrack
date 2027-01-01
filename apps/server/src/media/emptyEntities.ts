import type { Book, Movie, Season, Series, Tracking, Videogame } from '@metrack/domain';

function emptyTracking(): Tracking {
  return {
    status: 'planned',
    startedAt: null,
    finishedAt: null,
    rating: null,
    review: null,
    rewatches: [],
    pendingReview: false,
  };
}

export function emptyMovie(): Omit<Movie, 'id'> {
  return {
    tmdbId: null,
    jellyfinId: null,
    title: '',
    originalTitle: null,
    originalLanguage: null,
    releaseDate: null,
    overview: null,
    genres: [],
    cast: [],
    director: null,
    runtime: null,
    follow: false,
    note: null,
    slug: null,
    tags: [],
    animeOverride: null,
    cover: null,
    banner: null,
    ...emptyTracking(),
  };
}

export function emptySeries(): Omit<Series, 'id'> {
  return {
    tmdbId: null,
    tvdbId: null,
    tmdbEpisodeGroup: null,
    jellyfinId: null,
    title: '',
    originalTitle: null,
    originalLanguage: null,
    firstAirDate: null,
    overview: null,
    genres: [],
    cast: [],
    follow: false,
    note: null,
    slug: null,
    tags: [],
    animeOverride: null,
    review: null,
    episodeRuntime: null,
    nextEpisode: null,
    nextEpisodeCheckedAt: null,
    cover: null,
    banner: null,
  };
}

export function emptySeason(): Omit<Season, 'id'> {
  return {
    seriesId: 0,
    number: 1,
    tmdbSeasonNumber: null,
    jellyfinId: null,
    title: null,
    overview: null,
    firstAirDate: null,
    episodeCount: null,
    watchedCount: 0,
    skippedCount: 0,
    slug: null,
    tags: [],
    cover: null,
    banner: null,
    wantsRewatch: false,
    ...emptyTracking(),
  };
}

export function emptyVideogame(): Omit<Videogame, 'id'> {
  return {
    igdbId: null,
    steamAppId: null,
    steamGridDbId: null,
    title: '',
    gameType: null,
    parentIgdbId: null,
    parentId: null,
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
    cover: null,
    banner: null,
    ...emptyTracking(),
  };
}

export function emptyBook(): Omit<Book, 'id'> {
  return {
    openLibraryId: null,
    isbn: null,
    title: '',
    authors: [],
    publisher: null,
    pageCount: null,
    releaseDate: null,
    overview: null,
    genres: [],
    cover: null,
    note: null,
    timeSpentMinutes: null,
    slug: null,
    tags: [],
    ...emptyTracking(),
  };
}
