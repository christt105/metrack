import type { WrappedCount } from './WrappedCount.js';
import type { WrappedDatedItem } from './WrappedDatedItem.js';
import type { WrappedGameHours } from './WrappedGameHours.js';
import type { WrappedGameOfYear } from './WrappedGameOfYear.js';
import type { WrappedPlayedGame } from './WrappedPlayedGame.js';

/**
 * The game cards. A game was played in a period when Steam last saw it played in it, it has a pass started or finished in it, an achievement unlocked in it, or playtime in it. `played` lists the first few of the `playedCount` games, most played first; `achievements` counts the achievements unlocked in the period and `perfect` the games with every achievement whose last unlock falls in it. `genres` and `platforms` count the games played.
 */
export interface WrappedGames {
  playedCount: number;
  played: WrappedPlayedGame[];
  started: number;
  finished: WrappedDatedItem[];
  achievements: number;
  perfect: WrappedDatedItem[];
  hours: WrappedGameHours;
  gameOfYear: WrappedGameOfYear | null;
  genres: WrappedCount[];
  platforms: WrappedCount[];
}
