export interface CommunityBackfillLimits {
  /** Movies, seasons, games or books per batch. */
  entries: number;
  /** Series whose watched episodes are read per batch. */
  series: number;
}
