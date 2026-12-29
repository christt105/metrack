import type { MediaStatus } from '../MediaStatus.js';

/** What an import would leave a season at. */
export interface ImportSeasonPreview {
  number: number;
  status: MediaStatus;
  /** Episodes that would become watched. */
  added: number;
  /** The rating it would get; left out when it would get none. */
  rating?: number;
}
