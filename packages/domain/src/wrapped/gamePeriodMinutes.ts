import type { TimeSpent } from '../timeSpent/TimeSpent.js';
import type { WrappedPeriod } from './WrappedPeriod.js';

/**
 * The minutes played in the period per game, from each game's minutes placed by summary year (see `wrappedGameTime`); games with none placed in it are left out. Null when no game has minutes placed in the period, so the period's playtime is unknown rather than zero.
 */
export function gamePeriodMinutes(
  gameTimes: ReadonlyMap<number, TimeSpent | null>,
  period: WrappedPeriod,
): Map<number, number> | null {
  const year = String(period.year);
  const minutes = new Map<number, number>();
  for (const [videogameId, time] of gameTimes) {
    const played = time?.byYear[year] ?? 0;
    if (played > 0) minutes.set(videogameId, played);
  }
  return minutes.size === 0 ? null : minutes;
}
