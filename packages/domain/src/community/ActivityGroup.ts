import type { ActivityCollection } from './ActivityCollection.js';
import type { ActivityRow } from './ActivityRow.js';

export interface ActivityGroup {
  person: ActivityRow['person'];
  collection: ActivityCollection;
  itemId: number;
  title: string;
  cover: string | null;
  day: string;
  actions: {
    kind: ActivityRow['kind'];
    season: number | null;
    episodeCount: number;
    range: [number, number] | null;
  }[];
}
