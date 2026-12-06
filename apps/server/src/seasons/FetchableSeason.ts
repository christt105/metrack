import type { Season } from '@metrack/domain';

/** What fetching a season's catalog reads from its row. */
export type FetchableSeason = Pick<
  Season,
  'id' | 'number' | 'episodeGroup' | 'tmdbSeasonNumber' | 'episodeCount'
>;
