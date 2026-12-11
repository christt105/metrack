import type { SeriesAiring } from './SeriesAiring.js';

/** Reads what a provider says about a series' episodes with one request. */
export interface SeriesAiringSource {
  airing(tmdbId: number): Promise<SeriesAiring>;
}
