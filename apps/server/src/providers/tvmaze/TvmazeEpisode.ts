/** The part of a TVmaze episode metrack reads. Specials have no number. */
export interface TvmazeEpisode {
  season: number;
  number: number | null;
  name?: string | null;
  airdate?: string | null;
}
