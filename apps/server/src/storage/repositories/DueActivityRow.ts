import type { ActivityRow } from '@metrack/domain';

/** What a notification says about one activity. */
export type DueActivityRow = Pick<
  ActivityRow,
  | 'kind'
  | 'collection'
  | 'itemId'
  | 'seriesId'
  | 'seasonNumber'
  | 'title'
  | 'cover'
  | 'episodeCount'
  | 'episodes'
>;
