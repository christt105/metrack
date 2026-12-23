import { pickNextSeason } from '../next/pickNextSeason.js';
import { isPublished } from '../publicPage/isPublished.js';
import type { Season } from '../Season.js';
import type { FriendProgressPlan } from './FriendProgressPlan.js';

/**
 * Chooses the season that tells someone's progress in a series from their season entries, in the order they follow.
 * Null when they started none, or when the last one they started is pending review: a season pending review never
 * tells anything, and only a later one can. Of several seasons in progress it is the last one with something watched,
 * unlike in the next-episode list, which goes back to the first. An intention to watch a season again is private, an open rewatch counts.
 */
export function planFriendProgress(
  seasons: readonly Season[],
  today: string,
): FriendProgressPlan | null {
  const regular = seasons
    .filter((season) => season.number !== 0)
    .sort((a, b) => a.number - b.number);
  const last = regular.filter((season) => season.status !== 'planned').at(-1);
  if (last && !isPublished(last)) return null;
  const next = pickNextSeason(
    seasons.filter(isPublished).map((season) => ({
      ...season,
      wantsRewatch: false,
      rewatches: season.rewatches.filter((viewing) => viewing.finishedAt === null),
    })),
    today,
  );
  const furthest = regular.findLast(
    (season) => season.status === 'in_progress' && isPublished(season) && season.watchedCount > 0,
  );
  const pick =
    next && furthest && !next.rewatch && !next.newSeason ? { ...next, season: furthest } : next;
  const season = pick && !pick.newSeason ? pick.season : last;
  if (!season) return null;
  const unaired = ({ firstAirDate }: Season) => firstAirDate === null || firstAirDate > today;
  return {
    season,
    pick,
    complete: regular.every(
      (other) =>
        other.number === season.number ||
        (isPublished(other) &&
          (other.status === 'completed' ||
            (other.status === 'planned' && other.number > season.number && unaired(other)))),
    ),
    announced: regular.some((other) => other.number > season.number),
  };
}
