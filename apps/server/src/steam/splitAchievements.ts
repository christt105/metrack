import { matchAchievementGroups, type DlcCandidate } from '@metrack/domain';
import type { SteamAchievementGroups } from '../providers/steam/SteamAchievementGroups.js';
import type { SteamPlayerAchievement } from '../providers/steam/SteamPlayerAchievement.js';
import { summarizeAchievements } from '../providers/steam/summarizeAchievements.js';
import type { SteamAchievementsSplit } from './SteamAchievementsSplit.js';

/**
 * Splits the achievements of a base game by Steam group. A group belongs to a DLC when it goes to a DLC of the library
 * or Steam names the DLC's app for it; every other group (group 0, and groups such as a co-op campaign) is the base
 * game's. The base game counts its groups and keeps the unlock days of every group no DLC of the library takes; each
 * DLC counts its group, or none when no group is its own. Without `groups` (Steam did not say) every achievement is
 * the base game's and the DLC are left out.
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
  const dlcGroups = new Set([
    ...taken,
    ...groups.groups.filter((group) => group.dlcAppId !== null).map((group) => group.id),
  ]);
  const own = player.filter((achievement) => !dlcGroups.has(groupOf(achievement)));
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
