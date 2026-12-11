import type { Videogame } from '../Videogame.js';
import type { WrappedItem } from './WrappedItem.js';

/** A game played in a period: its playtime placed in it (null when no game has playtime placed in the period, see `WrappedGameHours`), the last day it was seen played in it and its achievements unlocked in it. */
export interface WrappedGameActivity {
  game: Videogame;
  item: WrappedItem;
  periodMinutes: number | null;
  lastDate: string;
  unlocks: number;
}
