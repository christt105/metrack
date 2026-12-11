import { calendarThings } from './calendarThings.js';
import { datedCount } from './datedCount.js';
import { gamePeriodMinutes } from './gamePeriodMinutes.js';
import { playedGames } from './playedGames.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedPeriod } from './WrappedPeriod.js';

/** How many dated things a period has (see `datedCount`). */
export function datedInPeriod(facts: WrappedFacts, period: WrappedPeriod): number {
  return datedCount(
    calendarThings(facts, period),
    playedGames(facts, period, gamePeriodMinutes(facts.gameTimes, period)),
  );
}
