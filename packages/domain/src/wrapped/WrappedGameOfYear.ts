import type { WrappedItem } from './WrappedItem.js';

/**
 * The game of the year: picked among the games with a pass (first or rewatch) finished in the period, dropped games aside: the most played in the period when its playtime is known (`periodHours`, see `WrappedGameHours`), else the best rated (`finishedRating`), else the one with the most lifetime playtime (`lifetimeHours`). When that picks none, the same order over every game played, where the best rated one is `rating`. `minutes` is the playtime the reason refers to: in the period, or lifetime.
 */
export interface WrappedGameOfYear {
  item: WrappedItem;
  reason: 'periodHours' | 'finishedRating' | 'rating' | 'lifetimeHours';
  minutes: number | null;
}
