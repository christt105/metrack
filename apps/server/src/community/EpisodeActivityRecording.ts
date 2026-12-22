import type { ActivityRecording } from './ActivityRecording.js';

export interface EpisodeActivityRecording extends ActivityRecording {
  seasonId: number;
}
