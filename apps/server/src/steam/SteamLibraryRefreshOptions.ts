/** How much of the daily refresh one run may do. */
export interface SteamLibraryRefreshOptions {
  /** The most users one run refreshes. */
  maxUsers: number;
  /** The most D1 statements one run writes across users; a library that needs more is finished by the next runs. */
  maxStatements: number;
}
