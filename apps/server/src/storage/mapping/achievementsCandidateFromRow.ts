import type { SteamAchievementsCandidate } from '../repositories/SteamAchievementsCandidate.js';
import type { Row } from './Row.js';
import { num, parseList, text } from './rowMapping.js';

export function achievementsCandidateFromRow(row: Row): SteamAchievementsCandidate {
  return {
    userId: Number(row.user_id),
    videogameId: Number(row.videogame_id),
    steamAppId: String(row.steam_appid),
    steamId: String(row.steam_id),
    achievementsUnlocked: num(row.achievements_unlocked),
    achievementsTotal: num(row.achievements_total),
    achievementsLastUnlockedAt: text(row.achievements_last_unlocked_at),
    achievementUnlocks: row.achievement_unlocks == null ? null : parseList(row.achievement_unlocks),
  };
}
