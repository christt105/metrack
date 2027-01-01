import type { PlacedWatch } from '../import/PlacedWatch.js';
import type { ListyUnplaced } from './ListyUnplaced.js';

export interface ListyWatches {
  placed: PlacedWatch[];
  unplaced: ListyUnplaced[];
}
