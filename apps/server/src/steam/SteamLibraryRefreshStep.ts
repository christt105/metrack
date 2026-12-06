/** What one user's refresh step wrote: games and statements, and whether nothing is left to write. */
export interface SteamLibraryRefreshStep {
  games: number;
  statements: number;
  complete: boolean;
}
