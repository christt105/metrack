/** An invented series that both the fake TMDB and the fake TVmaze of an import test know. */
export interface FakeImportSeries {
  tmdbId: number;
  tvmazeId: number;
  imdbId: string | null;
  tvdbId: number | null;
  name: string;
  /** How many episodes each season has, from season 1. */
  seasons: number[];
}
