import { finishedIn } from './finishedIn.js';
import type { WrappedBestCategory } from './WrappedBestCategory.js';
import type { WrappedBestList } from './WrappedBestList.js';
import type { WrappedDatedItem } from './WrappedDatedItem.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedGameActivity } from './WrappedGameActivity.js';
import type { WrappedPass } from './WrappedPass.js';
import { WRAPPED_LIMITS } from './WRAPPED_LIMITS.js';
import type { WrappedPeriod } from './WrappedPeriod.js';

function lastRated<T>(
  passes: readonly (WrappedPass<T> & { finishedAt: string })[],
): WrappedDatedItem[] {
  const items = new Map<string, WrappedDatedItem>();
  for (const pass of passes) {
    if (pass.item.rating === null) continue;
    items.set(`${pass.item.kind}:${pass.item.id}`, { item: pass.item, date: pass.finishedAt });
  }
  return [...items.values()];
}

function bestOf(
  category: WrappedBestCategory,
  rated: readonly WrappedDatedItem[],
): WrappedBestList {
  const rating = Math.max(...rated.map((entry) => entry.item.rating!));
  const top = rated
    .filter((entry) => entry.item.rating === rating)
    .sort((a, b) => a.date.localeCompare(b.date) || a.item.title.localeCompare(b.item.title));
  return { category, rating, total: top.length, items: top.slice(0, WRAPPED_LIMITS.bestItems) };
}

/**
 * The best of the period per category: movies, seasons and books with a pass finished in it, and games played in it, that the user rated. A category with enough rated items has its own list; the others share a `mixed` one. Each list keeps the highest rating present.
 */
export function wrappedBest(
  facts: WrappedFacts,
  period: WrappedPeriod,
  played: readonly WrappedGameActivity[],
): WrappedBestList[] {
  const categories: [WrappedBestCategory, WrappedDatedItem[]][] = [
    ['movie', lastRated(finishedIn(facts.movies, period))],
    ['season', lastRated(finishedIn(facts.seasons, period))],
    [
      'videogame',
      played
        .filter((activity) => activity.item.rating !== null)
        .map((activity) => ({ item: activity.item, date: activity.lastDate })),
    ],
    ['book', lastRated(finishedIn(facts.books, period))],
  ];
  const lists: WrappedBestList[] = [];
  const mixed: WrappedDatedItem[] = [];
  for (const [category, rated] of categories) {
    if (rated.length >= WRAPPED_LIMITS.bestRated) lists.push(bestOf(category, rated));
    else mixed.push(...rated);
  }
  if (mixed.length > 0) lists.push(bestOf('mixed', mixed));
  return lists;
}
