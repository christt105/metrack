import type { WrappedGameActivity } from './WrappedGameActivity.js';
import type { WrappedThing } from './WrappedThing.js';

/** The calendar things of a period plus the games played in it without a finished pass, which have no thing of their own. */
export function datedCount(
  things: readonly WrappedThing[],
  played: readonly WrappedGameActivity[],
): number {
  const finished = new Set(
    things.filter((thing) => thing.item.kind === 'videogame').map((thing) => thing.item.id),
  );
  return things.length + played.filter((activity) => !finished.has(activity.game.id)).length;
}
