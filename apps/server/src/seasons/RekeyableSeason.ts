/** The season whose new catalog the users' watches move to: its series, its metrack number and its ordering. */
export interface RekeyableSeason {
  seriesId: number;
  number: number;
  /** The TMDB ordering the season belongs to, null for a regular season. */
  episodeGroup: string | null;
}
