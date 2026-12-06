import type { Book } from '../Book.js';
import type { Movie } from '../Movie.js';
import type { Season } from '../Season.js';
import type { Series } from '../Series.js';
import type { Videogame } from '../Videogame.js';
import type { WrappedItem } from './WrappedItem.js';

const NONE = { seriesId: null, seasonNumber: null, seasonTitle: null } as const;

export function movieItem(movie: Movie): WrappedItem {
  return {
    ...NONE,
    kind: 'movie',
    id: movie.id,
    title: movie.title,
    cover: movie.cover,
    banner: movie.banner,
    rating: movie.rating,
  };
}

export function seasonItem(season: Season, series: Series | undefined): WrappedItem {
  return {
    kind: 'season',
    id: season.id,
    title: series?.title ?? season.title ?? '',
    seriesId: season.seriesId,
    seasonNumber: season.number,
    seasonTitle: season.title,
    cover: season.cover ?? series?.cover ?? null,
    banner: season.banner ?? series?.banner ?? null,
    rating: season.rating,
  };
}

export function seriesItem(series: Series): WrappedItem {
  return {
    ...NONE,
    kind: 'series',
    id: series.id,
    title: series.title,
    cover: series.cover,
    banner: series.banner,
    rating: null,
  };
}

export function gameItem(game: Videogame): WrappedItem {
  return {
    ...NONE,
    kind: 'videogame',
    id: game.id,
    title: game.title,
    cover: game.cover,
    banner: game.banner,
    rating: game.rating,
  };
}

export function bookItem(book: Book): WrappedItem {
  return {
    ...NONE,
    kind: 'book',
    id: book.id,
    title: book.title,
    cover: book.cover,
    banner: null,
    rating: book.rating,
  };
}
