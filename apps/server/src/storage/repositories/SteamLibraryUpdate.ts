/**
 * What Steam says about one game of a user's library: its lifetime playtime and last played time. `entry` is false
 * when the stored entry already matches, `snapshot` is false when the month's snapshot already holds the minutes and
 * `day` is false when the minutes cannot exceed the stored time, so nothing is added to the day's playtime.
 */
export interface SteamLibraryUpdate {
  videogameId: number;
  minutes: number;
  lastPlayedAt: string | null;
  entry: boolean;
  snapshot: boolean;
  day: boolean;
}
