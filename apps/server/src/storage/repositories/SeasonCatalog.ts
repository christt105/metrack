import type { Episode, EpisodeSource } from '@metrack/domain';

/** The complete stored catalog of a season with only the number, air date and id of its episodes. */
export interface SeasonCatalog {
  seasonId: number;
  source: EpisodeSource;
  episodes: Episode[];
}
