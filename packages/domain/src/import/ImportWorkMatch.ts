import type { ImportWorkPick } from './ImportWorkPick.js';

/** What one game or book of a history is on its provider or in the library. */
export interface ImportWorkMatch {
  /** `unavailable` when the provider did not answer, `busy` when it asked to slow down and is worth asking again. */
  result: 'found' | 'not_found' | 'unavailable' | 'busy';
  pick: ImportWorkPick | null;
}
