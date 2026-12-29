import type { MediaStatus } from '../MediaStatus.js';

/** What an import would leave a season at. */
export interface ImportSeasonPreview {
  number: number;
  status: MediaStatus;
  /** Episodes that would become watched. */
  added: number;
}
