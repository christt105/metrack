import type { SeasonEpisodes } from '@metrack/domain';

/** What fetching a season's catalog again stored. */
export interface SeasonCatalogUpdate {
  /** The catalog now stored. */
  catalog: SeasonEpisodes;
  /** Whether a season row or entry changed with it: the episode count was written or a completed entry reopened. */
  changed: boolean;
}
