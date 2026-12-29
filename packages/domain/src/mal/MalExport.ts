import type { MalEntry } from './MalEntry.js';
import type { MalExtras } from './MalExtras.js';

/** The part of a MyAnimeList export that metrack reads. */
export interface MalExport {
  entries: MalEntry[];
  extras: MalExtras;
}
