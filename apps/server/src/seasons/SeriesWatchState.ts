import type { Episode, EpisodePlacement, EpisodeWatches, SeriesSeasonInput } from '@metrack/domain';

/** The user's seasons of a series whose episodes are known, and what they watched of the series. */
export interface SeriesWatchState {
  seasons: SeriesSeasonInput[];
  placement: { id: number; number: number; episodes: readonly Episode[] }[];
  /** Undefined when the user has no watches row for the series. */
  watches: EpisodeWatches | undefined;
  version: number | null;
  positions: Readonly<Record<string, EpisodePlacement>>;
  /** The keys of the episodes the user skipped. */
  skipped: string[];
}
