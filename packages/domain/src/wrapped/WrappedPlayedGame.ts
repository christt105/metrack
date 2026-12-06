import type { WrappedItem } from './WrappedItem.js';

/** A game played in a period, with its playtime in the period (null when unknown), its lifetime playtime and the day Steam last saw it played. */
export interface WrappedPlayedGame {
  item: WrappedItem;
  periodMinutes: number | null;
  lifetimeMinutes: number | null;
  lastPlayedAt: string | null;
}
