import { lastUnlock, type Collection, type Videogame } from '@metrack/domain';
import type { FinishDateProposal } from './FinishDateProposal';

export function proposedFinishDate(
  collection: Collection,
  detail: object,
  today: string,
): FinishDateProposal {
  const unlocked = collection === 'games' ? lastUnlock(detail as Videogame) : null;
  if (!unlocked) return { date: today, fromAchievements: false };
  return { date: unlocked < today ? unlocked : today, fromAchievements: true };
}
