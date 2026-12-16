import type { NextEpisodeGroup } from '../api/NextEpisodeGroup.js';

export interface NextClassification {
  group: NextEpisodeGroup;
  /** The day of the latest activity of the row, `YYYY-MM-DD`, or null when there is none. */
  activityOn: string | null;
}
