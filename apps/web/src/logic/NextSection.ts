import type { NextEpisodeGroup, NextEpisodeRow } from '@metrack/domain';

/** The rows of one group of the Next tab. */
export interface NextSection {
  group: NextEpisodeGroup;
  rows: NextEpisodeRow[];
}
