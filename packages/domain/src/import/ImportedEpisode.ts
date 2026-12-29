/** A watched episode, named by its TMDB episode id. */
export interface ImportedEpisode {
  tmdbId: number;
  /** ISO `YYYY-MM-DD`, or null when it was watched on an unknown date. */
  watchedOn: string | null;
}
