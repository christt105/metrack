import type { MovieDateState } from './MovieDateState.js';

/** The state of a movie that was never looked at. */
export function emptyMovieDateState(): MovieDateState {
  return {
    officialDate: null,
    spainDate: null,
    pendingOfficialDate: null,
    pendingSpainDate: null,
    pendingOfficialSince: null,
    pendingSpainSince: null,
    checkedAt: null,
    officialEvent: null,
    officialEventAt: null,
    spainEventAt: null,
  };
}
