import { editionlessTitleKey } from './editionlessTitleKey.js';
import { hasWantedTitle } from './hasWantedTitle.js';
import type { ImportWorkCandidate } from './ImportWorkCandidate.js';
import type { ImportWorkPick } from './ImportWorkPick.js';
import type { ImportWorkWanted } from './ImportWorkWanted.js';
import { isSameWork } from './isSameWork.js';
import { spelledNumbersAsDigits } from './spelledNumbersAsDigits.js';

/** The same game or book once, keeping the one that says it is in the library, known by every title of both. */
function unique(candidates: readonly ImportWorkCandidate[]): ImportWorkCandidate[] {
  const kept = new Map<string, ImportWorkCandidate>();
  for (const candidate of candidates) {
    const key = candidate.externalId ?? `entry:${candidate.entryId}`;
    const other = kept.get(key);
    if (!other) {
      kept.set(key, candidate);
      continue;
    }
    const [first, second] =
      other.entryId === null && candidate.entryId !== null
        ? [candidate, other]
        : [other, candidate];
    kept.set(key, { ...first, titles: [...new Set([...first.titles, ...second.titles])] });
  }
  return [...kept.values()];
}

/** The candidates whose title only differs from the history's in how it writes numbers. */
function titledWithDigits(
  wanted: ImportWorkWanted,
  candidates: readonly ImportWorkCandidate[],
): ImportWorkCandidate[] {
  const digits = { ...wanted, title: spelledNumbersAsDigits(wanted.title) };
  return candidates.filter((candidate) =>
    hasWantedTitle(digits, {
      ...candidate,
      titles: candidate.titles.map(spelledNumbersAsDigits),
    }),
  );
}

function closest(
  candidates: readonly ImportWorkCandidate[],
  year: number | null,
): ImportWorkCandidate | undefined {
  const distance = (candidate: ImportWorkCandidate): number =>
    year === null || candidate.year === null ? Infinity : Math.abs(candidate.year - year);
  return [...candidates].sort(
    (a, b) => Number(a.entryId === null) - Number(b.entryId === null) || distance(a) - distance(b),
  )[0];
}

/**
 * Chooses what a game or book of a history is. It is sure only when one single candidate has its title, its year and,
 * for a book, its author, and the library has no other edition of it under another name. Otherwise the closest one is
 * doubtful: one with the title first, also with its numbers written as digits, else the first the provider found. `candidates` has the library's first.
 */
export function pickImportWork(
  wanted: ImportWorkWanted,
  candidates: readonly ImportWorkCandidate[],
): ImportWorkPick | null {
  const all = unique(candidates);
  const same = all.filter((candidate) => isSameWork(wanted, candidate));
  if (same.length === 1) {
    const [candidate] = same as [ImportWorkCandidate];
    const title = editionlessTitleKey(wanted.title);
    const otherEdition =
      candidate.entryId === null &&
      all.some(
        (other) =>
          other !== candidate &&
          other.entryId !== null &&
          other.titles.some((one) => editionlessTitleKey(one) === title),
      );
    return { certainty: otherEdition ? 'doubtful' : 'sure', candidate };
  }
  let titled = same.length > 0 ? same : all.filter((one) => hasWantedTitle(wanted, one));
  if (titled.length === 0) titled = titledWithDigits(wanted, all);
  const candidate = closest(titled, wanted.year) ?? all.find((one) => one.entryId === null);
  return candidate ? { certainty: 'doubtful', candidate } : null;
}
