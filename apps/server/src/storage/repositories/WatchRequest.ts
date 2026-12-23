/** The season of someone's series whose watched episodes are needed. */
export interface WatchRequest {
  userId: number;
  seriesId: number;
  seasonId: number;
  /** Whether the dates of the viewings matter, and not only which episodes are watched. */
  dated: boolean;
}
