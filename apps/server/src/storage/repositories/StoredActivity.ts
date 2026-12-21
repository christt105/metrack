import type { ActivityCollection, ActivityKind } from '@metrack/domain';

export interface StoredActivity {
  kind: ActivityKind;
  collection: ActivityCollection;
  itemId: number;
  day: string;
  episodeCount: number;
  episodes: number[];
  updatedAt: string;
}
