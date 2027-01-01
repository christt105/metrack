/** A catalog movie or series that lacks a detail the background backfill fills in. */
export interface MissingTitleDetails {
  type: 'movie' | 'series';
  id: number;
  tmdbId: number;
  /** A movie whose running time is not stored either; never true for a series. */
  runtimeMissing: boolean;
}
