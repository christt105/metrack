import type { EpisodeWatches } from '../EpisodeWatches.js';
import type { UnmatchedEpisode } from './UnmatchedEpisode.js';
import type { PlannedEpisodePosition } from './PlannedEpisodePosition.js';
import type { SeasonChange } from './SeasonChange.js';

/** A series to create (`seriesId` null) or link, with the seasons whose viewings changed. */
export interface SeriesChange {
  seriesId: number | null;
  jellyfinId: string;
  tmdbId: number | null;
  tvdbId: number | null;
  title: string;
  year: number | null;
  seasons: SeasonChange[];
  /** The watched episodes of the series merged with the stored ones; present only when they change. */
  watches?: EpisodeWatches;
  watchVersion?: number | null;
  episodePositions?: PlannedEpisodePosition[];
  /** The series' skipped episode keys once the played ones are taken out; present only when they change. */
  skipped?: string[];
  /** The watched library episodes that could not be recorded, replacing the stored list; absent leaves it as it is, and connectors that predate it never send it. */
  unmatched?: UnmatchedEpisode[];
}
