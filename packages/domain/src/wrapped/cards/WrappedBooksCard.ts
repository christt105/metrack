import type { WrappedBooks } from '../WrappedBooks.js';

/** The books finished in the period. */
export interface WrappedBooksCard {
  kind: 'books';
  books: WrappedBooks;
}
