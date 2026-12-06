/** What one catch-up run did: the items handled per job and how many requests it made. */
export interface CatchUpTotals {
  seasonCatalogs: number;
  steamLibraries: number;
  steamAchievements: number;
  calls: number;
}
