import type { SteamAchievement } from '@metrack/domain';
import type { SteamPlayerAchievement } from '../providers/steam/SteamPlayerAchievement.js';
import type { SteamSchemaAchievement } from '../providers/steam/SteamSchemaAchievement.js';
import { steamAchievementIcon } from './steamAchievementIcon.js';

/**
 * Joins what a game defines with what the player unlocked. The schema decides which achievements exist and their
 * order; an achievement the player list lacks counts as locked, and one `groupOf` lacks is the base game's (group 0).
 * `percentages` gives the share of players per achievement. Unlocked ones come first, the latest unlock first.
 */
export function mergeAchievements(
  schema: SteamSchemaAchievement[],
  player: SteamPlayerAchievement[],
  groupOf: ReadonlyMap<string, number> = new Map(),
  percentages: ReadonlyMap<string, number> = new Map(),
): SteamAchievement[] {
  const byName = new Map(player.map((entry) => [entry.apiname, entry]));
  const merged = schema.map((definition, order) => {
    const entry = byName.get(definition.name);
    const unlocked = entry?.achieved === 1;
    const time = unlocked && entry?.unlocktime ? entry.unlocktime : 0;
    const hidden = definition.hidden === 1;
    const description = definition.description?.trim() ?? '';
    const icon = unlocked ? definition.icon : definition.icongray;
    const achievement: SteamAchievement = {
      apiName: definition.name,
      groupId: groupOf.get(definition.name) ?? 0,
      name: definition.displayName || entry?.name || definition.name,
      description: hidden && !unlocked ? null : description || null,
      hidden,
      iconUrl: icon ? steamAchievementIcon(icon) : null,
      unlocked,
      unlockedAt: time > 0 ? new Date(time * 1000).toISOString() : null,
      percent: percentages.get(definition.name) ?? null,
    };
    return { achievement, time, order };
  });
  merged.sort((a, b) => {
    if (a.achievement.unlocked !== b.achievement.unlocked) return a.achievement.unlocked ? -1 : 1;
    return b.time - a.time || a.order - b.order;
  });
  return merged.map((item) => item.achievement);
}
