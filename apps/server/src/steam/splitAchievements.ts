import { matchAchievementGroups, type DlcCandidate } from '@metrack/domain';
import type { SteamAchievementGroups } from '../providers/steam/SteamAchievementGroups.js';
import type { SteamPlayerAchievement } from '../providers/steam/SteamPlayerAchievement.js';
import { summarizeAchievements } from '../providers/steam/summarizeAchievements.js';
import type { SteamAchievementsSplit } from './SteamAchievementsSplit.js';

/**
 * Splits the achievements of a base game by Steam group. The base game counts group 0 and keeps the unlock days of
 * every group no DLC takes; each DLC counts its group, or none when no group is its own. Without `groups` (Steam did
 * not say) every achievement is the base game's and the DLC are left out.
 */
export function splitAchievements(
  player: readonly SteamPlayerAchievement[],
  groups: SteamAchievementGroups | undefined,
  dlcs: readonly DlcCandidate[],
): SteamAchievementsSplit {
  if (!groups) {
    return { base: summarizeAchievements([...player]), dlcs: new Map(), groupGames: new Map() };
  }
  const groupGames = matchAchievementGroups(groups.groups, dlcs);
  const groupOf = (achievement: SteamPlayerAchievement): number =>
    groups.groupOf.get(achievement.apiname ?? '') ?? 0;
  const taken = new Set(groupGames.keys());
  const own = player.filter((achievement) => groupOf(achievement) === 0);
  const kept = summarizeAchievements(
    player.filter((achievement) => !taken.has(groupOf(achievement))),
  );
  const base = {
    ...summarizeAchievements(own),
    lastUnlockTime: kept.lastUnlockTime,
    unlockDays: kept.unlockDays,
  };
  const byGame = new Map<number, number>([...groupGames].map(([group, game]) => [game, group]));
  return {
    base,
    dlcs: new Map(
      dlcs.map((dlc) => {
        const group = byGame.get(dlc.id);
        return [
          dlc.id,
          summarizeAchievements(
            group === undefined
              ? []
              : player.filter((achievement) => groupOf(achievement) === group),
          ),
        ];
      }),
    ),
    groupGames,
  };
}
