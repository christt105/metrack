import type { MediaStatus } from '../MediaStatus.js';

/** One anime of a MyAnimeList export: a season, part of one, a movie or a whole series, as MyAnimeList splits them. */
export interface MalEntry {
  malId: number;
  title: string;
  /** Whether MyAnimeList calls it a movie. Only used when nothing else tells. */
  movie: boolean;
  /** How many episodes it has; 0 when MyAnimeList does not know. */
  total: number;
  watched: number;
  status: MediaStatus;
  /** From 1 to 10; 0 when it has no score. */
  score: number;
  /** ISO `YYYY-MM-DD`, or null when there is no whole day to trust. */
  startedOn: string | null;
  finishedOn: string | null;
}
