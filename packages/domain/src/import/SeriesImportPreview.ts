import type { ImportSeasonPreview } from './ImportSeasonPreview.js';
import type { ImportedSeason } from './ImportedSeason.js';

/** What importing a series would do, worked out without writing anything. */
export interface SeriesImportPreview {
  /** The seasons with something to add. */
  seasons: ImportSeasonPreview[];
  /** What to send to import it. */
  watches: ImportedSeason[];
  added: number;
  /** Watched episodes the library already has, or that the user skipped. */
  known: number;
}
