import type { MovieDateEventKind } from './MovieDateEventKind.js';

/**
 * What was last confirmed about a movie's premiere dates, kept for the catalog entry. A new value is only confirmed
 * when it is seen in two consecutive looks, so the value of the first look is held as pending meanwhile.
 */
export interface MovieDateState {
  officialDate: string | null;
  spainDate: string | null;
  pendingOfficialDate: string | null;
  pendingSpainDate: string | null;
  /** When the movie was last looked at; null when it never was. */
  checkedAt: string | null;
  officialEvent: MovieDateEventKind | null;
  officialEventAt: string | null;
  spainEventAt: string | null;
}
