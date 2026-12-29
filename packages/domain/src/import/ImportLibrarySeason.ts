import type { MediaStatus } from '../MediaStatus.js';

/** A season the user already has, as an import sees it. */
export interface ImportLibrarySeason {
  /** The number TMDB gives it in the ordering the user follows. */
  number: number;
  /** The number metrack shows and builds `s<season>e<episode>` keys with. */
  ownNumber: number;
  status: MediaStatus;
  startedAt: string | null;
  finishedAt: string | null;
  rating: number | null;
}
