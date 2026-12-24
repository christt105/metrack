import type { SearchableType } from './SearchableType.js';
import type { StartingStatus } from './STARTING_STATUSES.js';

/**
 * Body of `POST /api/titles`. With `status` the title is added already tracked: `startedAt` and `finishedAt` (ISO
 * dates) are optional, and the state of a series goes to its first season that is not started. A title added as
 * completed without `finishedAt` finishes today; `finishedAt: null` leaves it without a finish date.
 */
export interface AddTitleRequest {
  type: SearchableType;
  externalId: string;
  status?: StartingStatus;
  startedAt?: string;
  finishedAt?: string | null;
}
