import type { Videogame } from '../Videogame.js';

/** The day of a game's most recent achievement unlock; null when none is known. */
export function lastUnlock(game: Videogame): string | null {
  const unlocks = game.achievementUnlocks ?? [];
  return unlocks.length > 0 ? [...unlocks].sort().at(-1)! : game.achievementsLastUnlockedAt;
}
