/** A season whose shared episode catalog is missing or incomplete, with what fetching it needs. */
export interface CatalogCandidate {
  seasonId: number;
  seriesId: number;
  /** The season's metrack number. */
  number: number;
  /** The TMDB ordering the season belongs to, null for a regular season. */
  episodeGroup: string | null;
  tmdbSeasonNumber: number | null;
  episodeCount: number | null;
  seriesTmdbId: number;
}
