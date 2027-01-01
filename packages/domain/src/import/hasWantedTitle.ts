import { importTitleKey } from './importTitleKey.js';
import type { ImportWorkCandidate } from './ImportWorkCandidate.js';
import type { ImportWorkWanted } from './ImportWorkWanted.js';

/** Whether a candidate has the title of a history and, when the history names one, its author. The year is not compared. */
export function hasWantedTitle(wanted: ImportWorkWanted, candidate: ImportWorkCandidate): boolean {
  const title = importTitleKey(wanted.title);
  if (title === null || !candidate.titles.some((one) => importTitleKey(one) === title))
    return false;
  if (wanted.author === null) return true;
  const author = importTitleKey(wanted.author);
  return author !== null && candidate.authors.some((one) => importTitleKey(one) === author);
}
