import type { ImageCandidate } from '@metrack/domain';
import type { ImageProviderGroup } from './ImageProviderGroup';

const KNOWN_ORDER = ['tmdb', 'tvdb', 'steam', 'steamgriddb', 'igdb', 'openlibrary', 'metrack'];

/** The position of a provider in the picker: the known ones in a fixed order, the rest after them. */
function rank(provider: string): number {
  const index = KNOWN_ORDER.indexOf(provider);
  return index === -1 ? KNOWN_ORDER.length : index;
}

/** Orders two provider ids: known providers first in their fixed order, unknown ones last by raw name. */
export function compareProviders(a: string, b: string): number {
  const byRank = rank(a) - rank(b);
  if (byRank !== 0) return byRank;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Groups candidates by provider, ordered with `compareProviders`. Providers without candidates have no group. */
export function groupCandidatesByProvider(
  candidates: readonly ImageCandidate[],
): ImageProviderGroup[] {
  const groups = new Map<string, ImageCandidate[]>();
  for (const candidate of candidates) {
    const list = groups.get(candidate.provider);
    if (list) list.push(candidate);
    else groups.set(candidate.provider, [candidate]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => compareProviders(a, b))
    .map(([provider, list]) => ({ provider, candidates: list }));
}
