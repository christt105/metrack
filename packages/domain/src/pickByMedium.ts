import type { MediaType } from './MediaType.js';
import type { PerViewingMedium } from './PerViewingMedium.js';
import { viewingMediumOf } from './viewingMediumOf.js';

/** The entry of a table that matches how a title of this type is gone through. */
export function pickByMedium<T>(table: PerViewingMedium<T>, type: MediaType): T {
  return table[viewingMediumOf(type)];
}
