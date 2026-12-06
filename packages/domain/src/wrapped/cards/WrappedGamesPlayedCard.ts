import type { WrappedDatedItem } from '../WrappedDatedItem.js';
import type { WrappedGameHours } from '../WrappedGameHours.js';
import type { WrappedPlayedGame } from '../WrappedPlayedGame.js';

/** The games played, started and finished in the period. `hours.lifetimeMinutes` is lifetime playtime, not the period's. */
export interface WrappedGamesPlayedCard {
  kind: 'gamesPlayed';
  playedCount: number;
  played: WrappedPlayedGame[];
  started: number;
  finished: WrappedDatedItem[];
  hours: WrappedGameHours;
}
