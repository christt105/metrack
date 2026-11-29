/**
 * The ordering of a series a release is reconciled against: `episodeGroup` is the TMDB episode group, or null for
 * the regular seasons. `updatesNextEpisode` says whether the next episode the release announces is stored on the
 * series, which only the ordering the user follows does.
 */
export interface ReconcileOrdering {
  episodeGroup: string | null;
  updatesNextEpisode: boolean;
}
