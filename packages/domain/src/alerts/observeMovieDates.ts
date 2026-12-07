import type { MovieDateObservation } from './MovieDateObservation.js';
import type { MovieDateState } from './MovieDateState.js';

/** How long a new value must have been pending before a look can confirm it. */
export const PENDING_CONFIRMATION_HOURS = 6;

const HOUR_MS = 3_600_000;

interface Pending {
  date: string | null;
  since: string | null;
}

/**
 * Decides what one date becomes: `confirmed` when the observation has been pending long enough, otherwise the
 * pending value, which keeps its first-seen time while the same value is seen again.
 */
function step(
  confirmed: string | null,
  pending: Pending,
  observed: string | null,
  now: string,
): { confirmed: string | null; pending: Pending; becameConfirmed: boolean } {
  if (observed === null || observed === confirmed) {
    return { confirmed, pending: { date: null, since: null }, becameConfirmed: false };
  }
  if (pending.date !== observed || pending.since === null) {
    return { confirmed, pending: { date: observed, since: now }, becameConfirmed: false };
  }
  if (Date.parse(now) - Date.parse(pending.since) >= PENDING_CONFIRMATION_HOURS * HOUR_MS) {
    return { confirmed: observed, pending: { date: null, since: null }, becameConfirmed: true };
  }
  return { confirmed, pending, becameConfirmed: false };
}

/**
 * The state after one more look at a movie. The first look ever is recorded silently, so a movie that is followed
 * long after its dates were announced does not alert. Afterwards a new official date, a changed one or a new Spanish
 * date is confirmed only when a later look sees it again at least six hours after it was first seen, because the
 * provider is edited by its community and every follower runs its own looks. A date that disappears is ignored, and
 * a Spanish date that moves is updated without an event.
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
      pendingOfficialSince: null,
      pendingSpainSince: null,
      checkedAt: now,
    };
  }
  const next: MovieDateState = { ...state, checkedAt: now };

  const official = step(
    state.officialDate,
    { date: state.pendingOfficialDate, since: state.pendingOfficialSince },
    observed.officialDate,
    now,
  );
  next.officialDate = official.confirmed;
  next.pendingOfficialDate = official.pending.date;
  next.pendingOfficialSince = official.pending.since;
  if (official.becameConfirmed) {
    next.officialEvent = state.officialDate === null ? 'announced' : 'changed';
    next.officialEventAt = now;
  }

  const spain = step(
    state.spainDate,
    { date: state.pendingSpainDate, since: state.pendingSpainSince },
    observed.spainDate,
    now,
  );
  next.spainDate = spain.confirmed;
  next.pendingSpainDate = spain.pending.date;
  next.pendingSpainSince = spain.pending.since;
  if (spain.becameConfirmed && state.spainDate === null) next.spainEventAt = now;
  return next;
}
