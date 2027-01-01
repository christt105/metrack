import type { ListyExport } from './ListyExport.js';
import type { ListySeries } from './ListySeries.js';
import type { ListyTitle } from './ListyTitle.js';

function episodesOf(title: ListyTitle | ListySeries): number {
  if (!('seasons' in title)) return 0;
  return title.seasons.reduce(
    (sum, { watched }) => sum + (watched?.filter(Boolean).length ?? 0),
    0,
  );
}

function isBetter(next: ListyTitle, kept: ListyTitle): boolean {
  if (next.marked !== kept.marked) return next.marked;
  const more = episodesOf(next) - episodesOf(kept);
  if (more !== 0) return more > 0;
  return (next.updatedOn ?? '') > (kept.updatedOn ?? '');
}

function unique<T extends ListyTitle>(titles: readonly T[]): T[] {
  const kept = new Map<number | T, T>();
  for (const title of titles) {
    const key = title.tmdbId ?? title;
    const other = kept.get(key);
    if (!other || isBetter(title, other)) kept.set(key, title);
  }
  return [...kept.values()];
}

/**
 * Joins several files in one. A title in more than one list is taken once: the marked one, then the one with more
 * watched episodes, then the one changed last.
 */
export function mergeListyExports(files: readonly ListyExport[]): ListyExport {
  return {
    movies: unique(files.flatMap((file) => file.movies)),
    series: unique(files.flatMap((file) => file.series)),
    unsupportedLists: files.reduce((sum, file) => sum + file.unsupportedLists, 0),
  };
}
