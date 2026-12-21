import type { ActivityRecording } from '../../community/ActivityRecording.js';

/** How an `update` treats catalog columns other users also hold. */
export interface UpdateOptions {
  recordActivity?: (
    before: Record<string, unknown>,
    after: Record<string, unknown>,
  ) => ActivityRecording;
  expectedWatches?: { seriesId: number; version: number | null };
  /** Writes catalog columns even when other users have the row, changing them for all of them. Never the default. */
  allowSharedCatalog?: boolean;
}
