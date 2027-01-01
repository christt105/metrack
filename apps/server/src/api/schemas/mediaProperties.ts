import {
  MAX_TIME_SPENT_MINUTES,
  MEDIA_STATUSES,
  RATING_MAX,
  RATING_MIN,
  type Collection,
} from '@metrack/domain';
import {
  nullableDate,
  nullableInteger,
  nullableSlug,
  nullableString,
  stringList,
  title,
} from './fieldTypes.js';
import { viewingItem } from './viewingItem.js';

type Properties = Record<string, object>;

const tracking: Properties = {
  status: { enum: [...MEDIA_STATUSES] },
  startedAt: nullableDate,
  finishedAt: nullableDate,
  rating: { type: ['integer', 'null'], minimum: RATING_MIN, maximum: RATING_MAX },
  review: nullableString,
  rewatches: { type: 'array', items: viewingItem },
  pendingReview: { type: 'boolean' },
};

const timeSpentMinutes = {
  type: ['integer', 'null'],
  minimum: 0,
  maximum: MAX_TIME_SPENT_MINUTES,
};

const animeOverride = { type: ['boolean', 'null'] };

const common: Properties = { slug: nullableSlug, tags: stringList };

/** Editable fields of each collection. Images are changed through the image routes. */
export const MEDIA_PROPERTIES: Record<Collection, Properties> = {
  movies: {
    ...common,
    animeOverride,
    ...tracking,
    tmdbId: nullableInteger,
    jellyfinId: nullableString,
    title,
    originalTitle: nullableString,
    releaseDate: nullableDate,
    overview: nullableString,
    genres: stringList,
    cast: stringList,
    director: nullableString,
    follow: { type: 'boolean' },
    note: nullableString,
  },
  series: {
    ...common,
    animeOverride,
    tmdbId: nullableInteger,
    tvdbId: nullableInteger,
    jellyfinId: nullableString,
    title,
    originalTitle: nullableString,
    firstAirDate: nullableDate,
    overview: nullableString,
    genres: stringList,
    cast: stringList,
    follow: { type: 'boolean' },
    note: nullableString,
    review: nullableString,
  },
  seasons: {
    ...common,
    ...tracking,
    number: { type: 'integer', minimum: 0 },
    tmdbSeasonNumber: nullableInteger,
    jellyfinId: nullableString,
    title: nullableString,
    overview: nullableString,
    firstAirDate: nullableDate,
    episodeCount: nullableInteger,
  },
  games: {
    ...common,
    ...tracking,
    igdbId: nullableInteger,
    steamAppId: nullableString,
    steamGridDbId: nullableInteger,
    parentId: nullableInteger,
    title,
    releaseDate: nullableDate,
    overview: nullableString,
    genres: stringList,
    developer: nullableString,
    platforms: stringList,
    note: nullableString,
    timeSpentMinutes,
  },
  books: {
    ...common,
    ...tracking,
    openLibraryId: nullableString,
    isbn: nullableString,
    title,
    authors: stringList,
    publisher: nullableString,
    pageCount: nullableInteger,
    releaseDate: nullableDate,
    overview: nullableString,
    genres: stringList,
    note: nullableString,
    timeSpentMinutes,
  },
};
