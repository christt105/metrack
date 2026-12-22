import type { MediaStatus } from '../MediaStatus.js';
import type { Collection } from '../api/collections.js';

/** An entry an entry page links to. */
export interface RelatedEntry {
  collection: Collection;
  id: number;
  title: string;
  cover: string | null;
  status: MediaStatus | null;
  rating: number | null;
}
