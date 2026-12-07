import type { MovieDateEventKind } from './MovieDateEventKind.js';

/**
 * What was last confirmed about a movie's premiere dates, kept for the catalog entry. A new value is only confirmed
 * when it is seen again at least `PENDING_CONFIRMATION_HOURS` after it was first seen, so it is held as pending meanwhile.
 */
export interface MovieDateState {
  officialDate: string | null;
  spainDate: string | null;
  pendingOfficialDate: string | null;
  pendingSpainDate: string | null;
  /** When each pending value was first seen. */
  pendingOfficialSince: string | null;
  pendingSpainSince: string | null;
  /** When the movie was last looked at; null when it never was. */
  checkedAt: string | null;
  officialEvent: MovieDateEventKind | null;
  officialEventAt: string | null;
  spainEventAt: string | null;
}
