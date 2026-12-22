import type { StoredActivity } from './StoredActivity.js';

/** Activity to add only when it is not stored yet and the entry it comes from still has the version it was read at. */
export interface MissingActivity extends StoredActivity {
  sourceId: number;
  sourceVersion: string | number;
}
