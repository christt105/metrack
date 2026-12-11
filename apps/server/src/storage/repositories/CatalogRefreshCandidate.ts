/** A series whose episode catalogs the background refresh checks next. */
export interface CatalogRefreshCandidate {
  seriesId: number;
  tmdbId: number;
  /**
   * Whether some user follows another episode ordering of the series. The series' next episode is then numbered by
   * that ordering when the release watcher stores it, so the refresh leaves it alone.
   */
  otherOrderings: boolean;
}
