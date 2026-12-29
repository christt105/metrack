/**
 * Watched episodes of an entry that are not imported: TMDB does not have the season or that many episodes
 * (`missing`), or the counts of both sides do not agree on where they are (`unverified`).
 */
export interface UnplacedEpisodes {
  count: number;
  reason: 'missing' | 'unverified';
}
