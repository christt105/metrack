import type { FriendProgressPlan } from './FriendProgressPlan.js';

/** Whether `friendProgress` needs the watched episodes of the season; a completed one counts as watched to its end. */
export function needsEpisodeWatches({ season, pick }: FriendProgressPlan): boolean {
  return season.status !== 'completed' || pick?.rewatch === true;
}
