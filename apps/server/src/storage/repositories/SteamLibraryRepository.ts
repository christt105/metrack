import type { PlaytimeSnapshot } from './PlaytimeSnapshot.js';
import type { SteamLibraryUpdate } from './SteamLibraryUpdate.js';

/**
 * Steam's playtime and dates for the games of one user, by explicit user id (not scoped: the scheduled jobs pick
 * the user), and when each user's library was last refreshed from Steam.
 */
export interface SteamLibraryRepository {
  /**
   * Raises the stored time of each `entry` update to Steam's when greater (never lowers it), sets its last played
   * time when Steam gave one, and records the snapshot of the month of `at` for every update with minutes. One
   * atomic write.
   */
  apply(userId: number, updates: readonly SteamLibraryUpdate[], at: string): Promise<void>;
  snapshots(userId: number): Promise<PlaytimeSnapshot[]>;
  /** Up to `limit` users with a Steam id never refreshed or last refreshed before `before`, oldest first. */
  dueUsers(before: string, limit: number): Promise<number[]>;
  markRefreshed(userId: number, at: string): Promise<void>;
}
