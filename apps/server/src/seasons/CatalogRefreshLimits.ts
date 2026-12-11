/** The caps of one batch of the background catalog refresh. */
export interface CatalogRefreshLimits {
  /** The most series one batch checks. */
  series: number;
  /**
   * The most TMDB requests one batch may make: one per series checked, and `SEASON_FETCH_MAX_REQUESTS` set aside
   * for each season fetched again, whatever it ends up costing.
   */
  requests: number;
}
