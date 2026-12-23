import type { SeriesProgress } from './SeriesProgress.js';

/** A series someone is watching, with how far they are. */
export interface WatchingSeries {
  id: number;
  title: string;
  cover: string | null;
  progress: SeriesProgress;
}
