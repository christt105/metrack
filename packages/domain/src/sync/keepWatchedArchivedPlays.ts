import { makeDateOf } from './makeDateOf.js';
import type { PlayRecord } from './PlayRecord.js';
import { WATCHED_FRACTION } from './WATCHED_FRACTION.js';

/**
 * The playback without the plays of archived items that were not watched: a play of an id in `runtimes` is kept only
 * when that id's playback on its day, in `timeZone`, reaches `WATCHED_FRACTION` of the archived runtime (never when
 * the runtime is unknown), or when its day belongs to one of the id's `sittings` (see `findArchivedSittings`). So a
 * short play of a deleted file is never taken as a sign of when something was watched. Plays of other ids are kept as
 * they are.
 */
export function keepWatchedArchivedPlays(
  plays: readonly PlayRecord[],
  runtimes: ReadonlyMap<string, number | null>,
  timeZone: string,
  sittings: ReadonlyMap<string, ReadonlySet<string>> = new Map(),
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
    if (!runtimes.has(play.itemId)) return true;
    if (sittings.get(play.itemId)?.has(dateOf(play.playedAt))) return true;
    const runtime = runtimes.get(play.itemId) ?? null;
    return runtime !== null && (seconds.get(keyOf(play)) ?? 0) >= runtime * WATCHED_FRACTION;
  });
}
