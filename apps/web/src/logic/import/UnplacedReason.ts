/**
 * Why a watched episode has no place on TMDB: it is a special, which metrack does not track; no TMDB episode is
 * certainly the same one; part of the TMDB episode list could not be read; or the numbering of the history could not
 * be checked against TMDB's; or the season has another number of episodes on TMDB.
 */
export type UnplacedReason = 'special' | 'no_match' | 'unread' | 'unverified' | 'other_length';
