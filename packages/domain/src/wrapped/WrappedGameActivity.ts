import type { Videogame } from '../Videogame.js';
import type { WrappedItem } from './WrappedItem.js';

/** A game played in a period: its playtime in it (null when the snapshots do not cover the period), the last day it was seen played in it and its achievements unlocked in it. */
export interface WrappedGameActivity {
  game: Videogame;
  item: WrappedItem;
  periodMinutes: number | null;
  lastDate: string;
  unlocks: number;
}
