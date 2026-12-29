/** A watched movie to import. */
export interface ImportedMovieItem {
  kind: 'movie';
  /** Names the item in the answer; the client chooses it. */
  key: string;
  tmdbId: number;
  /** ISO `YYYY-MM-DD`, or null when it was watched on an unknown date. */
  watchedOn: string | null;
}
