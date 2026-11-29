import type { ImageCandidate } from '@metrack/domain';
import type { ImageLanguageFilter } from './ImageLanguageFilter';
import { NO_LANGUAGE } from './noLanguage';

/** Whether a candidate passes the filter. */
export function matchesLanguage(candidate: ImageCandidate, filter: ImageLanguageFilter): boolean {
  if (filter === 'all') return true;
  return filter.includes(candidate.language?.toLowerCase() || NO_LANGUAGE);
}

/** The candidates that pass the filter. */
export function filterCandidatesByLanguage(
  candidates: readonly ImageCandidate[],
  filter: ImageLanguageFilter,
): ImageCandidate[] {
  return candidates.filter((candidate) => matchesLanguage(candidate, filter));
}
