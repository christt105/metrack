import type { Videogame } from '@metrack/domain';

/** A game to check, with the achievements its entry stores now. */
export type SteamAchievementsGame = Pick<
  Videogame,
  | 'id'
  | 'steamAppId'
  | 'achievementsUnlocked'
  | 'achievementsTotal'
  | 'achievementsLastUnlockedAt'
  | 'achievementUnlocks'
>;
