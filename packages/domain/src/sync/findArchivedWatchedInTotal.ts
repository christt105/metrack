import type { PlayRecord } from './PlayRecord.js';
import { WATCHED_FRACTION } from './WATCHED_FRACTION.js';

/**
 * The ids in `runtimes` whose playback, added up over every day, reaches `WATCHED_FRACTION` of their known runtime:
 * the archived items watched in several sittings, which have no played mark of the media server to say so.
 */
export function findArchivedWatchedInTotal(
  plays: readonly PlayRecord[],
  runtimes: ReadonlyMap<string, number | null>,
): Set<string> {
  const seconds = new Map<string, number>();
  for (const play of plays) {
    if (!runtimes.has(play.itemId)) continue;
    seconds.set(play.itemId, (seconds.get(play.itemId) ?? 0) + play.watchedSeconds);
  }
  const watched = new Set<string>();
  for (const [itemId, total] of seconds) {
    const runtime = runtimes.get(itemId) ?? null;
    if (runtime !== null && total >= runtime * WATCHED_FRACTION) watched.add(itemId);
  }
  return watched;
}
