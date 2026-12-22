import type { EpisodePlacement } from '@metrack/domain';
import type { EpisodeActivityRecording } from '../../community/EpisodeActivityRecording.js';

export interface EpisodeWatchWriteOptions {
  expectedVersion?: number | null;
  activity?: readonly EpisodeActivityRecording[];
  positions?: Readonly<Record<string, EpisodePlacement>>;
  pendingReviewSeasonIds?: readonly number[];
}
