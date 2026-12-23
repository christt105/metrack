import type { CommentAuthor } from './CommentAuthor.js';

/** A comment as a visitor of a public page sees it: dated by day, with its Markdown rendered as safe HTML. */
export interface PublicComment {
  author: CommentAuthor;
  html: string;
  day: string;
  edited: boolean;
}
