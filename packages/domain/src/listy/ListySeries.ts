import type { ListySeason } from './ListySeason.js';
import type { ListyTitle } from './ListyTitle.js';

export interface ListySeries extends ListyTitle {
  seasons: ListySeason[];
}
