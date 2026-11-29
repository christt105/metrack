import type { EpisodeGroupSummary } from './EpisodeGroupSummary.js';

/** The season orderings TMDB offers for a series, with the one in use and the one metrack would pick. */
export interface EpisodeGroupOptions {
  /** The group the user follows for the series; null for the regular TMDB seasons. */
  current: string | null;
  groups: EpisodeGroupSummary[];
  /** The group suggested for the series: the one a refresh found, or the only "Seasons" group that has the seasons the user has locally and TMDB does not know. */
  suggested: string | null;
}
