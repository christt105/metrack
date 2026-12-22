import type { CommentAuthor } from './CommentAuthor.js';

/** A comment on someone's entry as a signed-in user sees it. `body` is plain text with line breaks. */
export interface EntryComment {
  id: number;
  author: CommentAuthor;
  body: string;
  createdAt: string;
  editedAt: string | null;
  /** Written by the viewer, who may edit it. */
  own: boolean;
  /** The viewer wrote it or owns the entry, so they may delete it. */
  removable: boolean;
}
