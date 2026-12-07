import { wikilinkName } from './markdown/wikilinkName.js';

/** The file names the wikilinks of a review point at, each once: what `linkResolver` has to resolve to render it. */
export function reviewLinkNames(review: string | null): string[] {
  if (review === null) return [];
  const names = new Set<string>();
  for (const match of review.matchAll(/\[\[(.*?)\]\]/g)) names.add(wikilinkName(match[1] ?? ''));
  return [...names];
}
