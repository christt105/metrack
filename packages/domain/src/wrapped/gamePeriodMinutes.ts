import type { WrappedPeriod } from './WrappedPeriod.js';
import type { WrappedPlaytime } from './WrappedPlaytime.js';

function previousMonth(month: string): string {
  const year = Number(month.slice(0, 4));
  const number = Number(month.slice(5, 7));
  return number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, '0')}`;
}

/**
 * The Steam minutes played in the period per game: the snapshot of the period's last month minus the one of the month before the period. Null unless the user has snapshots for both months. Snapshots are only kept for games with playtime, so a game missing from a covered month had none then.
 */
export function gamePeriodMinutes(
  playtime: readonly WrappedPlaytime[],
  period: WrappedPeriod,
): Map<number, number> | null {
  const before = previousMonth(period.start.slice(0, 7));
  const last = period.end.slice(0, 7);
  const atStart = new Map<number, number>();
  const atEnd = new Map<number, number>();
  for (const snapshot of playtime) {
    if (snapshot.month === before) atStart.set(snapshot.videogameId, snapshot.minutes);
    if (snapshot.month === last) atEnd.set(snapshot.videogameId, snapshot.minutes);
  }
  if (atStart.size === 0 || atEnd.size === 0) return null;
  const minutes = new Map<number, number>();
  for (const [videogameId, end] of atEnd) {
    const played = end - (atStart.get(videogameId) ?? 0);
    if (played > 0) minutes.set(videogameId, played);
  }
  return minutes;
}
