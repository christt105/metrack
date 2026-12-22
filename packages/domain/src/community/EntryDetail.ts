import type { MediaStatus } from '../MediaStatus.js';
import type { Collection } from '../api/collections.js';
import type { EntryLink } from './EntryLink.js';
import type { RelatedEntry } from './RelatedEntry.js';
import type { RelatedKind } from './RelatedKind.js';

/** What a public item page shows of one entry, as data. `review` is Markdown. */
export interface EntryDetail {
  collection: Collection;
  id: number;
  title: string;
  cover: string | null;
  banner: string | null;
  /** Null for a series, whose status lives on its seasons. */
  status: MediaStatus | null;
  rating: number | null;
  finishedAt: string | null;
  rewatches: string[];
  review: string | null;
  /** The entries the wikilinks of the review resolve to; the rest stay plain text. */
  links: EntryLink[];
  related: { kind: RelatedKind; entries: RelatedEntry[] } | null;
}
