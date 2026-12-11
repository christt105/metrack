import type { AchievementGroup } from '@metrack/domain';

/**
 * How `IPlayerService/GetGameAchievements` splits the achievements of a game: the group of each achievement by API
 * name (0 for the base game) and the groups other than the base game's, in Steam's order.
 */
export interface SteamAchievementGroups {
  groupOf: Map<string, number>;
  groups: AchievementGroup[];
}
