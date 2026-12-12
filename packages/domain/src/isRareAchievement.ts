export const RARE_ACHIEVEMENT_PERCENT = 10;

/** Whether fewer than one in ten players have an achievement; false when Steam gave no percentage. */
export function isRareAchievement(achievement: { percent: number | null }): boolean {
  return achievement.percent !== null && achievement.percent < RARE_ACHIEVEMENT_PERCENT;
}
