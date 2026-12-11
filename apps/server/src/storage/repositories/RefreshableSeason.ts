import type { SeasonEpisodes } from '@metrack/domain';

/** A regular season of a series as the background catalog refresh looks at it. */
export interface RefreshableSeason {
  seasonId: number;
  /** The season's metrack number. */
  number: number;
  tmdbSeasonNumber: number | null;
  /** Its stored shared catalog, undefined when it has none. */
  catalog: SeasonEpisodes | undefined;
  /** A user who has an entry for the season, the lowest id; null when nobody tracks it. */
  trackedBy: number | null;
}
