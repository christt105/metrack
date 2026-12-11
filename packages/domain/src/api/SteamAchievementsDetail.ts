import type { SteamAchievement } from './SteamAchievement.js';
import type { SteamAchievementSection } from './SteamAchievementSection.js';
import type { SteamAchievementsState } from './SteamAchievementsState.js';

/**
 * The achievements of one game: unlocked first, the latest unlock first, then the locked ones in Steam's order.
 * `unlocked` and `total` count the game's own achievements: a base game's without those of its DLC, a DLC's only its
 * group. `sections` splits `achievements` by group, the base game first; a game without DLC achievements has one.
 */
export interface SteamAchievementsDetail {
  state: SteamAchievementsState;
  unlocked: number;
  total: number;
  achievements: SteamAchievement[];
  sections: SteamAchievementSection[];
}
