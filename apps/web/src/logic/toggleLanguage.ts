import type { ImageLanguageFilter } from './ImageLanguageFilter';

/** Adds or removes one language from the filter; an empty selection means every language. */
export function toggleLanguage(filter: ImageLanguageFilter, key: string): ImageLanguageFilter {
  if (filter === 'all') return [key];
  const next = filter.includes(key) ? filter.filter((entry) => entry !== key) : [...filter, key];
  return next.length === 0 ? 'all' : next;
}
