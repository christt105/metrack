import type { ImageCandidate, ImageCandidateList } from '@metrack/domain';
import { filterCandidatesByLanguage } from './filterCandidatesByLanguage';
import { compareProviders, groupCandidatesByProvider } from './groupCandidatesByProvider';
import type { ImageLanguageFilter } from './ImageLanguageFilter';
import type { ImageSection } from './ImageSection';

function sectionsOf(
  candidates: readonly ImageCandidate[],
  failures: ReadonlyMap<string, string>,
  filter: ImageLanguageFilter,
  baseGame: boolean,
): ImageSection[] {
  const groups = new Map(
    groupCandidatesByProvider(candidates).map((group) => [group.provider, group.candidates]),
  );
  return [...new Set([...groups.keys(), ...failures.keys()])]
    .sort(compareProviders)
    .map((provider) => ({
      provider,
      baseGame,
      candidates: filterCandidatesByLanguage(groups.get(provider) ?? [], filter),
      failure: failures.get(provider) ?? null,
    }));
}

/**
 * One section per provider that gave candidates or failed, in provider order, then one per provider that gave images of
 * the base game of a DLC. Counts and candidates follow the language filter.
 */
export function buildImageSections(
  list: ImageCandidateList,
  filter: ImageLanguageFilter,
): ImageSection[] {
  const failures = new Map(list.failures.map((failure) => [failure.provider, failure.error]));
  return [
    ...sectionsOf(
      list.candidates.filter((candidate) => !candidate.baseGame),
      failures,
      filter,
      false,
    ),
    ...sectionsOf(
      list.candidates.filter((candidate) => candidate.baseGame),
      new Map(),
      filter,
      true,
    ),
  ];
}
