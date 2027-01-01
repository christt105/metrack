/**
 * What the steps of an import cost in subrequests, counting every fetch and every D1 statement, also those of a batch,
 * as measured by `importWorkerBudget.test.ts`. The Workers free plan allows 50 per request.
 */
export const IMPORT_BUDGET = {
  limit: 50,
  /** Sign-in with a token and the content version bump. */
  overhead: 4,
  /** A movie: looking it up, asking TMDB and writing it with its entry. */
  movie: 8,
  /** Looking for a series in the library. */
  findSeries: 1,
  /** Reading the watches and the seasons of one that is there. */
  readSeries: 2,
  /** Creating a series: asking TMDB, its row and entry and the note of when it was fetched. */
  createSeries: 6,
  /** Putting back in the regular ordering a series the user had followed in another one before deleting it. */
  resetOrdering: 3,
  /** Asking TMDB for the seasons of a series the user already has. */
  readSeasons: 1,
  /** Creating one season with its entry. */
  createSeason: 4,
  /** Reading the stored episodes of a season. */
  readCatalog: 1,
  /** Fetching and storing the episodes of a season. */
  fetchCatalog: 5,
  /** Correcting the episode count of the season when its episodes are more or fewer. */
  fixEpisodeCount: 4,
  /** The most a fetch costs: a season too large to read whole, which comes in chunks of single episodes. */
  fetchCatalogChunk: 24,
  /** Reading and writing the watches of a series, apart from its seasons. */
  writeWatches: 2,
  /** Writing the entry of one season with them. */
  writeSeason: 1,
  /** A game: the library, the sign-in and the metadata from IGDB, its rows, the pending mark and the link to its base game. */
  game: 16,
  /** A book: looking it up, asking Open Library for the work and writing it. */
  book: 9,
} as const;
