import type { WrappedTypeTime } from './WrappedTypeTime.js';

/**
 * Time spent in a period. `books` are the minutes typed in for books finished in it. `games` are the Steam minutes played in it, null when the snapshots do not cover the period (see `WrappedGameHours`). `minutes` adds them all up.
 */
export interface WrappedTime {
  minutes: number;
  movies: WrappedTypeTime;
  episodes: WrappedTypeTime;
  books: number;
  games: number | null;
}
