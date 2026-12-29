import type { ImportedSeason } from './ImportedSeason.js';

/** The watched episodes of a series to import. */
export interface ImportedSeriesItem {
  kind: 'series';
  /** Names the item in the answer; the client chooses it. */
  key: string;
  tmdbId: number;
  seasons: ImportedSeason[];
}
