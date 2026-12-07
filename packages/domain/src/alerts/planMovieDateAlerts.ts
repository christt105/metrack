import type { DateAlertKey } from './DateAlertKey.js';
import type { MovieDateState } from './MovieDateState.js';

/** How long after it was confirmed a date change can still be alerted, which also keeps newly followed titles quiet. */
export const DATE_ALERT_WINDOW_DAYS = 7;

const DAY_MS = 86_400_000;

/** The date alerts a movie is owed: confirmed changes inside the window whose key was not sent yet. */
export function planMovieDateAlerts(
  movieId: number,
  state: MovieDateState,
  sent: readonly DateAlertKey[],
  now: string,
): DateAlertKey[] {
  const recent = (at: string | null): boolean =>
    at !== null && Date.parse(now) - Date.parse(at) <= DATE_ALERT_WINDOW_DAYS * DAY_MS;
  const candidates: DateAlertKey[] = [];
  if (
    state.officialDate !== null &&
    state.officialEvent !== null &&
    recent(state.officialEventAt)
  ) {
    candidates.push({
      subjectType: 'movie',
      subjectId: movieId,
      kind: state.officialEvent === 'announced' ? 'date_announced' : 'date_changed',
      releaseDate: state.officialDate,
    });
  }
  if (state.spainDate !== null && recent(state.spainEventAt)) {
    candidates.push({
      subjectType: 'movie',
      subjectId: movieId,
      kind: 'date_es',
      releaseDate: state.spainDate,
    });
  }
  return candidates.filter(
    (key) =>
      !sent.some(
        (s) =>
          s.subjectType === key.subjectType &&
          s.subjectId === key.subjectId &&
          s.kind === key.kind &&
          s.releaseDate === key.releaseDate,
      ),
  );
}
