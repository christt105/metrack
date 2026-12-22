import type { NextEpisodeRow } from '../api/NextEpisodeRow.js';

/** What `classifyNextRow` needs to place one row. */
export interface NextClassificationInput {
  row: Pick<NextEpisodeRow, 'availability' | 'labels' | 'lastActivityAt'> & {
    episode: Pick<NextEpisodeRow['episode'], 'airDate'>;
  };
  pinned: boolean;
  /** The most recent viewing date of the series, `YYYY-MM-DD`, or null when it has none. */
  latestViewing: string | null;
  today: string;
  /** Days without activity after which a ready row is stale; null never. */
  staleAfterDays: number | null;
}
