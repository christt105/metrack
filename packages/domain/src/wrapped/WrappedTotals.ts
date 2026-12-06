/**
 * The headline counts of a period. Every pass counts, rewatches included: `movies` are viewings, `seasonsFinished`, `gamesFinished` and `books` are finished passes. `episodes` follow the time spent rules (see `seasonEpisodeViewings`). `reviews` are items with a review and a pass finished in the period; `rewatches` are the passes after the first finished in it.
 */
export interface WrappedTotals {
  movies: number;
  episodes: number;
  seasonsFinished: number;
  gamesFinished: number;
  books: number;
  reviews: number;
  rewatches: number;
}
