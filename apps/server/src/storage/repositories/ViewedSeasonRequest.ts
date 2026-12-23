/** A published season someone is watching, whose latest viewing is needed. */
export interface ViewedSeasonRequest {
  userId: number;
  seriesId: number;
  seasonId: number;
  seasonNumber: number;
  /** Whether the episodes are needed too, and not only the date. */
  listed: boolean;
  /** Whether the dates of the viewings of each episode matter, and not only which are watched. */
  dated: boolean;
  /** Without a stored catalog, take the date from every viewing of the series: none is of a season pending review. */
  wholeSeries: boolean;
}
