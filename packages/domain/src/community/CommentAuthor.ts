/** Who wrote a comment. `handle` and `avatar` are null while the author has no public page. */
export interface CommentAuthor {
  name: string;
  handle: string | null;
  avatar: string | null;
}
