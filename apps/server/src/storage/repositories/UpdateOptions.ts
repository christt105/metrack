import type { ActivityRecording } from '../../community/ActivityRecording.js';

/** How an `update` treats catalog columns other users also hold. */
export interface UpdateOptions {
  activity?: ActivityRecording;
  /** Writes catalog columns even when other users have the row, changing them for all of them. Never the default. */
  allowSharedCatalog?: boolean;
}
