import type { UnplacedEpisodes } from '@metrack/domain';

/**
 * Why an entry of a list has no place on TMDB: what `placeMalEntry` says, or it is a special, which metrack does not
 * track; another entry claims the same episodes; or the TMDB episode list could not be read whole.
 */
export type LeftOutReason = UnplacedEpisodes['reason'] | 'special' | 'overlap' | 'unread';
