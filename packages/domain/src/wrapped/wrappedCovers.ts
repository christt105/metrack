import type { WrappedItem } from './WrappedItem.js';
import { WRAPPED_LIMITS } from './WRAPPED_LIMITS.js';

/** The first items with a cover, without repeats, for the closing card. */
export function wrappedCovers(
  candidates: readonly (WrappedItem | null | undefined)[],
): WrappedItem[] {
  const covers = new Map<string, WrappedItem>();
  for (const item of candidates) {
    if (!item || item.cover === null) continue;
    const key = item.kind === 'season' ? `series:${item.seriesId}` : `${item.kind}:${item.id}`;
    if (!covers.has(key)) covers.set(key, item);
    if (covers.size === WRAPPED_LIMITS.covers) break;
  }
  return [...covers.values()];
}
