import type { UnplacedEpisodes } from '@metrack/domain';

/**
 * Why an entry of a list has no place on TMDB: what `placeMalEntry` says, or it is a special, which metrack does not
 * track; another entry claims the same episodes; or the TMDB episode list could not be read whole. For a series marked
 * whole, it has no day to deduce the episodes by, or none had aired by it.
 */
export type LeftOutReason =
  UnplacedEpisodes['reason'] | 'special' | 'overlap' | 'unread' | 'no_day' | 'not_aired';
