/** What each MyAnimeList id is on TMDB, cut down from Fribb/anime-lists to what the import reads. */
export interface AnimeTable {
  source: string;
  license: string;
  /** The day the source was read, as `YYYY-MM-DD`. */
  date: string;
  /** The TMDB movie of each MyAnimeList id. */
  movies: Record<string, number>;
  /** The TMDB series, its season (left out when the entry counts through all of them) and the episodes before it. */
  series: Record<string, [tmdbId: number, season?: number, offset?: number]>;
}
