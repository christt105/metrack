import type { ActivityCollection } from './ActivityCollection.js';
import type { ActivityKind } from './ActivityKind.js';
import type { CommunityPerson } from './CommunityPerson.js';

export interface ActivityRow {
  person: Pick<CommunityPerson, 'id' | 'name' | 'handle' | 'avatar'>;
  kind: ActivityKind;
  collection: ActivityCollection;
  itemId: number;
  seriesId: number | null;
  seasonNumber: number | null;
  title: string;
  cover: string | null;
  day: string;
  episodeCount: number;
  episodes: number[];
}
