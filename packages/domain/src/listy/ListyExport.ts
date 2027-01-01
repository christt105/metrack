import type { ListySeries } from './ListySeries.js';
import type { ListyTitle } from './ListyTitle.js';

export interface ListyExport {
  movies: ListyTitle[];
  series: ListySeries[];
  /** Lists of games, books or anything else that is not imported. */
  unsupportedLists: number;
}
