import { hasWantedTitle } from './hasWantedTitle.js';
import type { ImportWorkCandidate } from './ImportWorkCandidate.js';
import type { ImportWorkWanted } from './ImportWorkWanted.js';

/** Whether a candidate is what a history names: the same title, year and, for a book, author. */
export function isSameWork(wanted: ImportWorkWanted, candidate: ImportWorkCandidate): boolean {
  return (
    wanted.year !== null && candidate.year === wanted.year && hasWantedTitle(wanted, candidate)
  );
}
