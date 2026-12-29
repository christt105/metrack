/** What an import wrote. */
export interface ImportTally {
  /** Titles with something written. */
  titles: number;
  /** Episodes and movies that became watched. */
  added: number;
  /** Titles that already had everything. */
  skipped: number;
  /** Episodes the server refused because they are not in their season on TMDB. */
  rejected: number;
  /** The rows, by key, that could not be written, or not whole. */
  failed: string[];
}
