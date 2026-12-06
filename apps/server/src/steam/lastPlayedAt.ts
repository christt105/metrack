import type { SteamOwnedGame } from '../providers/steam/SteamOwnedGame.js';

/** The ISO time Steam says the game was last played, or null when it never was. */
export function lastPlayedAt(game: SteamOwnedGame): string | null {
  return game.rtime_last_played ? new Date(game.rtime_last_played * 1000).toISOString() : null;
}
