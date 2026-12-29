/** An episode as the service the history comes from numbers it. */
export interface SourceEpisode {
  season: number;
  number: number;
  title: string | null;
  /** ISO `YYYY-MM-DD`. */
  airDate: string | null;
}
