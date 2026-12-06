/** How much of the daily refresh one run may do. */
export interface SteamLibraryRefreshOptions {
  /** The most users one run refreshes. */
  maxUsers: number;
  /** The most games per user whose achievements one run checks. */
  achievements: number;
}
