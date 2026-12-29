import type { LeftOutReason } from './LeftOutReason';

/** An entry of a list, or the part of it, that is not imported. */
export interface LeftOutEntry {
  title: string;
  /** How many watched episodes stay out; 0 when none was watched. */
  episodes: number;
  reason: LeftOutReason;
}
