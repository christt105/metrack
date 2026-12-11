/** What a provider's series details say about its episodes, in the provider's own season numbering. */
export interface SeriesAiring {
  /** Such as `Returning Series`, `Ended` or `Canceled`; null when the provider does not say. */
  status: string | null;
  /** ISO `YYYY-MM-DD` of the last episode that aired, null when unknown. */
  lastAirDate: string | null;
  /** The next announced episode with a date, null when none is announced. */
  nextEpisode: {
    seasonNumber: number;
    episodeNumber: number;
    airDate: string;
    name: string | null;
  } | null;
  /** The seasons the provider lists, with how many episodes it has for each; null when it does not say. */
  seasons: { number: number; episodeCount: number | null }[];
}
