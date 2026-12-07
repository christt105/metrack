/** A game of some user whose Steam achievements are worth checking, with the Steam account to ask about. */
export interface SteamAchievementsCandidate {
  userId: number;
  videogameId: number;
  steamAppId: string;
  steamId: string;
  /** What the user's entry stores now, so a check can tell whether it changed anything. */
  achievementsUnlocked: number | null;
  achievementsTotal: number | null;
  achievementsLastUnlockedAt: string | null;
  achievementUnlocks: string[] | null;
}
