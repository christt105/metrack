import type { WrappedDatedItem } from '../WrappedDatedItem.js';

/** Achievements unlocked in the period and the games completed to 100%. */
export interface WrappedGameAchievementsCard {
  kind: 'gameAchievements';
  achievements: number;
  perfect: WrappedDatedItem[];
}
