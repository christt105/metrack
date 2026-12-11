import type { WrappedItem } from './WrappedItem.js';

/**
 * The game of the year: the most played in the period when its playtime is known (`periodHours`, see `WrappedGameHours`), else the best rated of the games played (`rating`), else the one with the most lifetime playtime (`lifetimeHours`). `minutes` is the playtime the reason refers to: in the period, or lifetime.
 */
export interface WrappedGameOfYear {
  item: WrappedItem;
  reason: 'periodHours' | 'rating' | 'lifetimeHours';
  minutes: number | null;
}
