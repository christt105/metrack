import type { WrappedGameActivity } from './WrappedGameActivity.js';
import type { WrappedThing } from './WrappedThing.js';

/** The calendar things of a period plus the games played in it that have no calendar thing of their own. */
export function datedCount(
  things: readonly WrappedThing[],
  played: readonly WrappedGameActivity[],
): number {
  const onCalendar = new Set(
    things.filter((thing) => thing.item.kind === 'videogame').map((thing) => thing.item.id),
  );
  return things.length + played.filter((activity) => !onCalendar.has(activity.game.id)).length;
}
