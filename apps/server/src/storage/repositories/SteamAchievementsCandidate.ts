/** A game of some user whose Steam achievements are worth checking, with the Steam account to ask about. */
export interface SteamAchievementsCandidate {
  userId: number;
  videogameId: number;
  steamAppId: string;
  steamId: string;
}
