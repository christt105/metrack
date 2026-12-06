import type { WrappedItem } from './WrappedItem.js';

/**
 * The season of the year. With `reason` `pace` it is the season watched with the most episodes per day between its first and last viewing in the period, among seasons that had fully aired before that first viewing; with `episodes`, no season qualified and it is the one with the most episodes in the period, `perDay` then null when it has no start date.
 */
export interface WrappedBinge {
  item: WrappedItem;
  reason: 'pace' | 'episodes';
  episodes: number;
  start: string | null;
  end: string;
  days: number | null;
  perDay: number | null;
}
