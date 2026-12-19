import { makeDateOf } from './makeDateOf.js';
import type { PlayRecord } from './PlayRecord.js';
import { WATCHED_FRACTION } from './WATCHED_FRACTION.js';

/**
 * The playback without the plays of archived items that were not watched: a play of an id in `runtimes` is kept only
 * when that id's playback on its day, in `timeZone`, reaches `WATCHED_FRACTION` of the archived runtime, and never
 * when the runtime is unknown. Every play of an id in `watchedInTotal` (see `findArchivedWatchedInTotal`) is kept too.
 * So a short play of a deleted file is never taken as a sign of when something was watched. Plays of other ids are
 * kept as they are.
 */
export function keepWatchedArchivedPlays(
  plays: readonly PlayRecord[],
  runtimes: ReadonlyMap<string, number | null>,
  timeZone: string,
  watchedInTotal: ReadonlySet<string> = new Set(),
): PlayRecord[] {
  const dateOf = makeDateOf(timeZone);
  const keyOf = (play: PlayRecord) => `${play.itemId}\n${dateOf(play.playedAt)}`;
  const seconds = new Map<string, number>();
  for (const play of plays) {
    if (!runtimes.has(play.itemId)) continue;
    const key = keyOf(play);
    seconds.set(key, (seconds.get(key) ?? 0) + play.watchedSeconds);
  }
  return plays.filter((play) => {
    if (!runtimes.has(play.itemId) || watchedInTotal.has(play.itemId)) return true;
    const runtime = runtimes.get(play.itemId) ?? null;
    return runtime !== null && (seconds.get(keyOf(play)) ?? 0) >= runtime * WATCHED_FRACTION;
  });
}
