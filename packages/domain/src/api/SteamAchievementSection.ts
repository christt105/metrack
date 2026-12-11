/**
 * The achievements of one Steam group, as Steam's achievements page shows them: the base game (group 0) or one DLC.
 * `name` is null for the base game; `gameId` is the game of the library the group belongs to, when there is one.
 */
export interface SteamAchievementSection {
  groupId: number;
  name: string | null;
  gameId: number | null;
  unlocked: number;
  total: number;
}
