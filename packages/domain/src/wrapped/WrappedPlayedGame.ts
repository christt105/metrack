import type { WrappedItem } from './WrappedItem.js';

/** A game played in a period, with its playtime placed in the period (null when unknown, see `WrappedGameHours`), its lifetime playtime and the day Steam last saw it played. */
export interface WrappedPlayedGame {
  item: WrappedItem;
  periodMinutes: number | null;
  lifetimeMinutes: number | null;
  lastPlayedAt: string | null;
}
