import { importTitleKey } from '../import/importTitleKey.js';
import type { ListyExport } from './ListyExport.js';
import type { ListyWork } from './ListyWork.js';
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

function isBetterWork(next: ListyWork, kept: ListyWork): boolean {
  if (next.marked !== kept.marked) return next.marked;
  return (next.updatedOn ?? '') > (kept.updatedOn ?? '');
}

function uniqueWorks<T extends ListyWork & { author?: string | null }>(works: readonly T[]): T[] {
  const kept = new Map<string | T, T>();
  for (const work of works) {
    const title = importTitleKey(work.title);
    const key =
      work.sourceId ??
      (title === null || work.year === null ? work : `${title}|${work.year}|${work.author ?? ''}`);
    const other = kept.get(key);
    if (!other || isBetterWork(work, other)) kept.set(key, work);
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
    games: uniqueWorks(files.flatMap((file) => file.games)),
    books: uniqueWorks(files.flatMap((file) => file.books)),
    unsupportedLists: files.reduce((sum, file) => sum + file.unsupportedLists, 0),
  };
}
