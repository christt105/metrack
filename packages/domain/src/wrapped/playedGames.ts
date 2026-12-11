import { inPeriod } from './inPeriod.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedGameActivity } from './WrappedGameActivity.js';
import { gameItem } from './itemRefs.js';
import type { WrappedPeriod } from './WrappedPeriod.js';

/**
 * The games played in the period: Steam last saw them played in it, they have a pass started or finished in it, an achievement unlocked in it or playtime in it. `perGame` is the playtime placed in the period (see `gamePeriodMinutes`), null when unknown.
 */
export function playedGames(
  facts: WrappedFacts,
  period: WrappedPeriod,
  perGame: ReadonlyMap<number, number> | null,
): WrappedGameActivity[] {
  const played: WrappedGameActivity[] = [];
  for (const game of facts.videogames) {
    const unlocks = (game.achievementUnlocks ?? []).filter((day) => inPeriod(day, period));
    const dates = [
      game.lastPlayedAt,
      game.startedAt,
      game.finishedAt,
      ...game.rewatches.flatMap((viewing) => [viewing.startedAt, viewing.finishedAt]),
      ...unlocks,
    ]
      .filter((date): date is string => inPeriod(date, period))
      .map((date) => date.slice(0, 10))
      .sort();
    const minutes = perGame === null ? null : (perGame.get(game.id) ?? 0);
    if (dates.length === 0 && !(minutes !== null && minutes > 0)) continue;
    played.push({
      game,
      item: gameItem(game),
      periodMinutes: minutes,
      lastDate: dates.at(-1) ?? period.end,
      unlocks: unlocks.length,
    });
  }
  return played;
}
