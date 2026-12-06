/**
 * What Steam says about one game of a user's library: its lifetime playtime and last played time. `entry` is false
 * when the stored entry already matches, `snapshot` is false when the month's snapshot already holds the minutes.
 */
export interface SteamLibraryUpdate {
  videogameId: number;
  minutes: number;
  lastPlayedAt: string | null;
  entry: boolean;
  snapshot: boolean;
}
