import type { ImageCandidate } from '@metrack/domain';
import { filterCandidatesByLanguage } from './filterCandidatesByLanguage';
import type { ImageLanguageFilter } from './ImageLanguageFilter';
import { NO_LANGUAGE } from './noLanguage';

/** The user's language plus the images without a language, or every language when that leaves nothing to pick. */
export function defaultLanguageFilter(
  candidates: readonly ImageCandidate[],
  userLanguage: string,
): ImageLanguageFilter {
  const preferred = [userLanguage, NO_LANGUAGE];
  return filterCandidatesByLanguage(candidates, preferred).length > 0 ? preferred : 'all';
}
