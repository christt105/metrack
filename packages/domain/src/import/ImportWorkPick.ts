import type { ImportWorkCandidate } from './ImportWorkCandidate.js';

/** The candidate chosen for a title. Only a `sure` one may be imported without the user confirming it. */
export interface ImportWorkPick {
  certainty: 'sure' | 'doubtful';
  candidate: ImportWorkCandidate;
}
