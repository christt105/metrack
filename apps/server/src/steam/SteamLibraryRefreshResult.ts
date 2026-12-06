/** What a run of the daily refresh did: users it handled, games it wrote, and whether more writes or users wait. */
export interface SteamLibraryRefreshResult {
  users: number;
  games: number;
  more: boolean;
}
