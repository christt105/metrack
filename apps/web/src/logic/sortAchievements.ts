import type { SteamAchievement } from '@metrack/domain';

export type AchievementOrder = 'steam' | 'rarity';

/** The achievements in `order`: Steam's own, or the least common first with those without a percentage last. */
export function sortAchievements(
  achievements: readonly SteamAchievement[],
  order: AchievementOrder,
): SteamAchievement[] {
  if (order === 'steam') return [...achievements];
  const rank = (achievement: SteamAchievement): number => achievement.percent ?? 101;
  return [...achievements].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
