import type { Collection } from '../api/collections.js';

/** The entry a wikilink of a review points at, by the file name it is written with. */
export interface EntryLink {
  name: string;
  collection: Collection;
  id: number;
}
