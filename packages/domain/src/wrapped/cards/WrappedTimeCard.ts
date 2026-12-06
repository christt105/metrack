import type { WrappedTypeTime } from '../WrappedTypeTime.js';

/**
 * Hours of the period by type. `games` are the Steam minutes played in the period, null when the snapshots do not cover it; `lifetimeGames` are the lifetime minutes of the games played, which never count in `minutes` and are only shown as lifetime. `missingRuntime` is how many movie viewings and episodes had no running time.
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
