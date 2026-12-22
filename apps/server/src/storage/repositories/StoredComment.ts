import type { ActivityCollection, EntryComment } from '@metrack/domain';

/** A comment with the entry it hangs from. */
export interface StoredComment {
  authorId: number;
  ownerId: number;
  collection: ActivityCollection;
  itemId: number;
  comment: EntryComment;
}
