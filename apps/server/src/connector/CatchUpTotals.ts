/** What one catch-up run did: the items handled per job and how many requests it made. */
export interface CatchUpTotals {
  seasonCatalogs: number;
  /** Series whose catalogs were checked against TMDB. */
  catalogRefresh: number;
  steamLibraries: number;
  steamAchievements: number;
  calls: number;
}
