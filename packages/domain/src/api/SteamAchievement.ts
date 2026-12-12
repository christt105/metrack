/** One achievement of a game for the signed-in user, in the language of the request. */
export interface SteamAchievement {
  apiName: string;
  /** Steam's achievement group: 0 for the base game, another number for the achievements of a DLC. */
  groupId: number;
  name: string;
  /** Null for a hidden achievement that is still locked: Steam does not reveal what it asks for. */
  description: string | null;
  hidden: boolean;
  /** The colour icon when unlocked, the grey one when locked. */
  iconUrl: string | null;
  unlocked: boolean;
  /** Date and time of the unlock; null when locked or when Steam gave no time. */
  unlockedAt: string | null;
  /** Share of the players of the game that have it, 0 to 100, as Steam counts them; null when Steam did not say. */
  percent: number | null;
}
