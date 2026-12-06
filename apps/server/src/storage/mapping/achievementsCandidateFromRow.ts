import type { SteamAchievementsCandidate } from '../repositories/SteamAchievementsCandidate.js';
import type { Row } from './Row.js';

export function achievementsCandidateFromRow(row: Row): SteamAchievementsCandidate {
  return {
    userId: Number(row.user_id),
    videogameId: Number(row.videogame_id),
    steamAppId: String(row.steam_appid),
    steamId: String(row.steam_id),
  };
}
