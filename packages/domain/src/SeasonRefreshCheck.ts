import type { Episode } from './Episode.js';

/** What deciding whether to fetch a stored season catalog again needs. */
export interface SeasonRefreshCheck {
  /** The episodes of the stored, complete catalog. */
  episodes: readonly Episode[];
  /** When the stored catalog was fetched, as an ISO timestamp. */
  fetchedAt: string;
  /** How many episodes the provider lists for the season now; null when it does not say. */
  providerEpisodeCount: number | null;
  /** Whether the series' next announced episode belongs to this season. */
  holdsNextEpisode: boolean;
}
