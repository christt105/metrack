import { daysBetween } from '../alerts/dayMath.js';
import { makeDateOf } from './makeDateOf.js';
import type { PlayRecord } from './PlayRecord.js';
import { SITTING_GAP_DAYS } from './SITTING_GAP_DAYS.js';
import { WATCHED_FRACTION } from './WATCHED_FRACTION.js';

/**
 * The archived items watched in several sittings, which have no played mark of the media server to say so: for each
 * id in `runtimes` with a known runtime, the days, in `timeZone`, of every run of plays at most `SITTING_GAP_DAYS`
 * apart whose playback added up reaches `WATCHED_FRACTION` of that runtime. Ids with no such run are left out.
 */
export function findArchivedSittings(
  plays: readonly PlayRecord[],
  runtimes: ReadonlyMap<string, number | null>,
  timeZone: string,
): Map<string, Set<string>> {
  const dateOf = makeDateOf(timeZone);
  const perItem = new Map<string, Map<string, number>>();
  for (const play of plays) {
    if (!runtimes.has(play.itemId)) continue;
    const perDay = perItem.get(play.itemId) ?? new Map<string, number>();
    const day = dateOf(play.playedAt);
    perDay.set(day, (perDay.get(day) ?? 0) + play.watchedSeconds);
    perItem.set(play.itemId, perDay);
  }
  const sittings = new Map<string, Set<string>>();
  for (const [itemId, perDay] of perItem) {
    const runtime = runtimes.get(itemId) ?? null;
    if (runtime === null) continue;
    const days = [...perDay.keys()].sort();
    const watched = new Set<string>();
    let run: string[] = [];
    let total = 0;
    const close = () => {
      if (total >= runtime * WATCHED_FRACTION) run.forEach((day) => watched.add(day));
    };
    for (const day of days) {
      const last = run[run.length - 1];
      if (last !== undefined && daysBetween(last, day) > SITTING_GAP_DAYS) {
        close();
        run = [];
        total = 0;
      }
      run.push(day);
      total += perDay.get(day) ?? 0;
    }
    close();
    if (watched.size > 0) sittings.set(itemId, watched);
  }
  return sittings;
}
