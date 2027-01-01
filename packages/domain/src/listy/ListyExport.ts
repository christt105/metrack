import type { ListyBook } from './ListyBook.js';
import type { ListyGame } from './ListyGame.js';
import type { ListySeries } from './ListySeries.js';
import type { ListyTitle } from './ListyTitle.js';

export interface ListyExport {
  movies: ListyTitle[];
  series: ListySeries[];
  games: ListyGame[];
  books: ListyBook[];
  /** Lists of a kind that is not imported. */
  unsupportedLists: number;
}
