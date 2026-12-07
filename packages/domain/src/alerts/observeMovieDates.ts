import type { MovieDateObservation } from './MovieDateObservation.js';
import type { MovieDateState } from './MovieDateState.js';

/**
 * The state after one more look at a movie. The first look ever is recorded silently, so a movie that is followed
 * long after its dates were announced does not alert. Afterwards a new official date, a changed one or a new Spanish
 * date is confirmed only when the next look sees it again, because the provider is edited by its community. A date
 * that disappears is ignored, and a Spanish date that moves is updated without an event.
 */
export function observeMovieDates(
  state: MovieDateState,
  observed: MovieDateObservation,
  now: string,
): MovieDateState {
  if (state.checkedAt === null) {
    return {
      ...state,
      officialDate: observed.officialDate,
      spainDate: observed.spainDate,
      pendingOfficialDate: null,
      pendingSpainDate: null,
      checkedAt: now,
    };
  }
  const next: MovieDateState = { ...state, checkedAt: now };

  const official = observed.officialDate;
  if (official === null || official === state.officialDate) {
    next.pendingOfficialDate = null;
  } else if (state.pendingOfficialDate === official) {
    next.officialEvent = state.officialDate === null ? 'announced' : 'changed';
    next.officialEventAt = now;
    next.officialDate = official;
    next.pendingOfficialDate = null;
  } else {
    next.pendingOfficialDate = official;
  }

  const spain = observed.spainDate;
  if (spain === null || spain === state.spainDate) {
    next.pendingSpainDate = null;
  } else if (state.pendingSpainDate === spain) {
    if (state.spainDate === null) next.spainEventAt = now;
    next.spainDate = spain;
    next.pendingSpainDate = null;
  } else {
    next.pendingSpainDate = spain;
  }
  return next;
}
