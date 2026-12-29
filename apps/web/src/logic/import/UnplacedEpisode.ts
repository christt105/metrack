import type { UnplacedReason } from './UnplacedReason';

/** A watched episode that is not imported, numbered as in the history. */
export interface UnplacedEpisode {
  season: number;
  number: number;
  title: string | null;
  reason: UnplacedReason;
}
