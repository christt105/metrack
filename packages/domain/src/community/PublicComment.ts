import type { CommentAuthor } from './CommentAuthor.js';

/** A comment as a visitor of a public page sees it: dated by day, in plain text with line breaks. */
export interface PublicComment {
  author: CommentAuthor;
  body: string;
  day: string;
  edited: boolean;
}
