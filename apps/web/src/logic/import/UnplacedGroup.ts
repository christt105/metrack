import type { UnplacedEpisode } from './UnplacedEpisode';
import type { UnplacedReason } from './UnplacedReason';

/** The episodes of a series left out for the same reason. */
export interface UnplacedGroup {
  reason: UnplacedReason;
  episodes: UnplacedEpisode[];
}
