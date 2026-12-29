import type { ImportLibrarySeason } from './ImportLibrarySeason.js';

/** What the user already has of a series, so a dry run can tell what an import would add. */
export interface ImportSeriesLibrary {
  seasons: ImportLibrarySeason[];
  /** The keys of the episodes with something recorded, see `episodeKey`. */
  recorded: string[];
  /** The keys of the episodes the user skipped. */
  skipped: string[];
}
