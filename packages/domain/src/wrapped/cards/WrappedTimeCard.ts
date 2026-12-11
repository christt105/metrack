import type { WrappedTypeTime } from '../WrappedTypeTime.js';

/**
 * Hours of the period by type. `games` are the minutes of games placed in the period, null when no game has any (see `WrappedGameHours`); `lifetimeGames` are the lifetime minutes of the games played, which never count in `minutes` and are only shown as lifetime. `missingRuntime` is how many movie viewings and episodes had no running time.
 */
export interface WrappedTimeCard {
  kind: 'time';
  minutes: number;
  movies: WrappedTypeTime;
  episodes: WrappedTypeTime;
  books: number;
  games: number | null;
  lifetimeGames: number | null;
  missingRuntime: number;
}
