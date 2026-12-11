import type { SteamPlayerAchievements } from '../providers/steam/SteamPlayerAchievements.js';

/**
 * The achievements of a base game split between it and its DLC: what the base game stores, what each DLC of the
 * library stores by game id, and the game each achievement group went to by group id.
 */
export interface SteamAchievementsSplit {
  base: SteamPlayerAchievements;
  dlcs: Map<number, SteamPlayerAchievements>;
  groupGames: Map<number, number>;
}
