import type { ImageCandidateList } from '@metrack/domain';
import { filterCandidatesByLanguage } from './filterCandidatesByLanguage';
import { compareProviders, groupCandidatesByProvider } from './groupCandidatesByProvider';
import type { ImageLanguageFilter } from './ImageLanguageFilter';
import type { ImageSection } from './ImageSection';

/** One section per provider that gave candidates or failed, in provider order. Counts and candidates follow the language filter. */
export function buildImageSections(
  list: ImageCandidateList,
  filter: ImageLanguageFilter,
): ImageSection[] {
  const failures = new Map(list.failures.map((failure) => [failure.provider, failure.error]));
  const groups = new Map(
    groupCandidatesByProvider(list.candidates).map((group) => [group.provider, group.candidates]),
  );
  return [...new Set([...groups.keys(), ...failures.keys()])]
    .sort(compareProviders)
    .map((provider) => ({
      provider,
      candidates: filterCandidatesByLanguage(groups.get(provider) ?? [], filter),
      failure: failures.get(provider) ?? null,
    }));
}
