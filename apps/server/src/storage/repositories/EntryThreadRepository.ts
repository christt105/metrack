import type { ReactionEmoji } from '@metrack/domain';
import type { EntryAddress } from './EntryAddress.js';
import type { EntryThread } from './EntryThread.js';
import type { ExportedComment } from './ExportedComment.js';
import type { ExportedReaction } from './ExportedReaction.js';
import type { StoredComment } from './StoredComment.js';

/**
 * Comments and reactions on entries. Every read and write of one entry checks, in its own statement, that others
 * may see the entry, so none of them answers for a hidden one or lands on it. Comments and reactions of people
 * whose account is waiting for deletion are shown only to themselves.
 */
export interface EntryThreadRepository {
  /** Undefined when others may not see the entry. A null viewer is a visitor. */
  thread(viewer: number | null, entry: EntryAddress): Promise<EntryThread | undefined>;
  /** Whether others may see the entry. */
  isVisible(entry: EntryAddress): Promise<boolean>;
  /** The new comment's id, or undefined when the entry is hidden or the author reached the hourly limit. */
  addComment(
    author: number,
    entry: EntryAddress,
    body: string,
    createdAt: string,
    hourStart: string,
  ): Promise<number | undefined>;
  /** Undefined when there is no such comment or others may not see its entry. */
  comment(viewer: number, id: number): Promise<StoredComment | undefined>;
  /** False when the comment is not the author's any more or its entry was hidden. */
  editComment(stored: StoredComment, body: string, editedAt: string): Promise<boolean>;
  /** False when the viewer may not delete it, it is gone or its entry was hidden. */
  deleteComment(viewer: number, stored: StoredComment): Promise<boolean>;
  /** Leaves the author's only reaction or changes it; false when the entry is hidden. */
  setReaction(
    author: number,
    entry: EntryAddress,
    emoji: ReactionEmoji,
    createdAt: string,
  ): Promise<boolean>;
  clearReaction(author: number, entry: EntryAddress): Promise<void>;
  commentsBy(author: number): Promise<ExportedComment[]>;
  reactionsBy(author: number): Promise<ExportedReaction[]>;
}
