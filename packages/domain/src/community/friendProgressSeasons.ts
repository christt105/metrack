import type { FriendProgressPlan } from './FriendProgressPlan.js';

/** The ids of the seasons whose catalog `friendProgress` reads: the one of the plan and the one that comes next. */
export function friendProgressSeasons({ season, pick }: FriendProgressPlan): number[] {
  return pick?.newSeason ? [season.id, pick.season.id] : [season.id];
}
