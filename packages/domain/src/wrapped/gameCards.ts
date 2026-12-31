import { hasAllAchievements } from '../hasAllAchievements.js';
import { normalizePlatforms } from '../platforms/normalizePlatforms.js';
import { finishedIn } from './finishedIn.js';
import { inPeriod } from './inPeriod.js';
import { lastUnlock } from './lastUnlock.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedGameActivity } from './WrappedGameActivity.js';
import type { WrappedGameOfYear } from './WrappedGameOfYear.js';
import type { WrappedGames } from './WrappedGames.js';
import { WRAPPED_LIMITS } from './WRAPPED_LIMITS.js';
import type { WrappedPeriod } from './WrappedPeriod.js';
import { topCounts } from './topCounts.js';

const lifetime = (activity: WrappedGameActivity): number => activity.game.timeSpentMinutes ?? 0;

function byPlaytime(a: WrappedGameActivity, b: WrappedGameActivity): number {
  return (
    (b.periodMinutes ?? 0) - (a.periodMinutes ?? 0) ||
    lifetime(b) - lifetime(a) ||
    b.lastDate.localeCompare(a.lastDate) ||
    a.item.title.localeCompare(b.item.title)
  );
}

function bestGame(
  played: readonly WrappedGameActivity[],
  covered: boolean,
): WrappedGameOfYear | null {
  const mostPlayed = [...played].sort(byPlaytime)[0];
  if (covered && mostPlayed !== undefined && (mostPlayed.periodMinutes ?? 0) > 0) {
    return { item: mostPlayed.item, reason: 'periodHours', minutes: mostPlayed.periodMinutes };
  }
  const best = played
    .filter((activity) => activity.game.rating !== null)
    .sort(
      (a, b) =>
        b.game.rating! - a.game.rating! ||
        lifetime(b) - lifetime(a) ||
        b.lastDate.localeCompare(a.lastDate),
    )[0];
  if (best !== undefined) {
    return { item: best.item, reason: 'rating', minutes: best.game.timeSpentMinutes };
  }
  const longest = [...played].sort((a, b) => lifetime(b) - lifetime(a))[0];
  return longest !== undefined && lifetime(longest) > 0
    ? { item: longest.item, reason: 'lifetimeHours', minutes: longest.game.timeSpentMinutes }
    : null;
}

function gameOfYear(
  facts: WrappedFacts,
  period: WrappedPeriod,
  played: readonly WrappedGameActivity[],
  covered: boolean,
): WrappedGameOfYear | null {
  const finished = new Set(
    finishedIn(facts.games, period)
      .filter((pass) => pass.source.status !== 'dropped')
      .map((pass) => pass.source.id),
  );
  const best = bestGame(
    played.filter((activity) => finished.has(activity.game.id)),
    covered,
  );
  if (best === null) return bestGame(played, covered);
  return best.reason === 'rating' ? { ...best, reason: 'finishedRating' } : best;
}

/** The game cards of a period from the games played in it. `covered` tells whether their period playtime is known (see `WrappedGameHours`). */
export function gameCards(
  facts: WrappedFacts,
  period: WrappedPeriod,
  played: readonly WrappedGameActivity[],
  covered: boolean,
): WrappedGames {
  const sorted = [...played].sort(byPlaytime);
  const known = played.filter((activity) => activity.game.timeSpentMinutes !== null);
  return {
    playedCount: played.length,
    played: sorted.slice(0, WRAPPED_LIMITS.playedGames).map((activity) => ({
      item: activity.item,
      periodMinutes: activity.periodMinutes,
      lifetimeMinutes: activity.game.timeSpentMinutes,
      lastPlayedAt: activity.game.lastPlayedAt,
    })),
    started: facts.games.filter((pass) => inPeriod(pass.startedAt, period)).length,
    finished: finishedIn(facts.games, period).map((pass) => ({
      item: pass.item,
      date: pass.finishedAt,
    })),
    achievements: played.reduce((sum, activity) => sum + activity.unlocks, 0),
    perfect: played
      .flatMap((activity) => {
        const last = lastUnlock(activity.game);
        return hasAllAchievements(activity.game) && last !== null && inPeriod(last, period)
          ? [{ item: activity.item, date: last.slice(0, 10) }]
          : [];
      })
      .sort((a, b) => a.date.localeCompare(b.date)),
    hours: {
      periodMinutes: covered
        ? played.reduce((sum, activity) => sum + (activity.periodMinutes ?? 0), 0)
        : null,
      lifetimeMinutes:
        known.length === 0 ? null : known.reduce((sum, activity) => sum + lifetime(activity), 0),
    },
    gameOfYear: gameOfYear(facts, period, played, covered),
    genres: topCounts(
      played.map((activity) => activity.game.genres),
      WRAPPED_LIMITS.topEntries,
    ),
    platforms: topCounts(
      played.map((activity) => normalizePlatforms(activity.game.platforms)),
      WRAPPED_LIMITS.topEntries,
    ),
  };
}
