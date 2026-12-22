import type { PlaytimeDay } from './PlaytimeDay.js';
import type { PlaytimeSnapshot } from './PlaytimeSnapshot.js';
import type { SteamAchievementsCandidate } from './SteamAchievementsCandidate.js';
import type { SteamLibraryUpdate } from './SteamLibraryUpdate.js';

/**
 * Steam's playtime and dates for the games of one user, by explicit user id (not scoped: the scheduled jobs pick
 * the user), and when each user's library was last refreshed from Steam.
 */
export interface SteamLibraryRepository {
  /**
   * Raises the stored time of each `entry` update to Steam's when greater (never lowers it), sets its last played
   * time when Steam gave one, records the snapshot of the month of `at` for every update with minutes and, for every
   * `day` update whose minutes exceed the stored time (which has one), adds the rise to the playtime of the day of
   * its last played time, or of `at` when it has none. One atomic write.
   */
  apply(userId: number, updates: readonly SteamLibraryUpdate[], at: string): Promise<void>;
  snapshots(userId: number): Promise<PlaytimeSnapshot[]>;
  /** The daily playtime of every game of `userId`, by game then day. */
  playtimeDays(userId: number): Promise<PlaytimeDay[]>;
  /** The snapshots of one game of `userId`, oldest month first. */
  gameSnapshots(userId: number, videogameId: number): Promise<PlaytimeSnapshot[]>;
  /** The minutes stored for `userId` in `month` (`YYYY-MM`), by game id, in one query. */
  monthSnapshots(userId: number, month: string): Promise<Map<number, number>>;
  /** Up to `limit` users with a Steam id never refreshed or last refreshed before `before`, oldest first. */
  dueUsers(before: string, limit: number): Promise<number[]>;
  /**
   * Up to `limit` games that are no DLC of another game, across users with a Steam id, whose achievements are worth
   * checking, most recently played first: never checked, played since the last check, or checked without their unlock
   * days stored (unless Steam said the game has no achievements) and not checked since `retryBefore`.
   */
  achievementsBacklog(retryBefore: string, limit: number): Promise<SteamAchievementsCandidate[]>;
  /**
   * Stamps the user as refreshed at `at`: either the library is complete or the attempt is over (Steam failed,
   * answered nothing or a write failed), so the user is due again a day later.
   */
  markRefreshed(userId: number, at: string): Promise<void>;
}
