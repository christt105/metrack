import type { WrappedTypeTime } from './WrappedTypeTime.js';

/**
 * Time spent in a period. `books` are the minutes of books placed in it: their time entries of days in it, plus the rest of the books finished in it. `games` are the minutes of games placed in it, null when no game has any (see `WrappedGameHours`). `minutes` adds them all up.
 */
export interface WrappedTime {
  minutes: number;
  movies: WrappedTypeTime;
  episodes: WrappedTypeTime;
  books: number;
  games: number | null;
}
