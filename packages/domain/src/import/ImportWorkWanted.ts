/** What a history says a game or book is. */
export interface ImportWorkWanted {
  title: string;
  year: number | null;
  /** Null for a game, and for a book the history names no author of. */
  author: string | null;
}
