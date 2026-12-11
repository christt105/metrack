/** What a provider says about whether a series still airs, as the background catalog refresh reads it. */
export interface SeriesActivity {
  /** The provider's status of the series, such as `Returning Series`, `Ended` or `Canceled`; null when unknown. */
  status: string | null;
  /** ISO `YYYY-MM-DD` of the next announced episode, null when none is announced. */
  nextEpisodeAirDate: string | null;
  /** ISO `YYYY-MM-DD` of the last episode that aired, null when unknown. */
  lastAirDate: string | null;
}
