import type { MovieDateEventKind, MovieDateState } from '@metrack/domain';
import type { Row } from './Row.js';
import type { SqlValue } from './SqlValue.js';
import { text } from './rowMapping.js';

export const SELECT_MOVIE_DATES_SQL = `SELECT official_date, spain_date, pending_official_date, pending_spain_date,
  pending_official_since, pending_spain_since, dates_checked_at, official_event, official_event_at, spain_event_at FROM movie WHERE id = ?`;

export const SAVE_MOVIE_DATES_SQL = `UPDATE movie SET official_date = ?, spain_date = ?, pending_official_date = ?,
  pending_spain_date = ?, pending_official_since = ?, pending_spain_since = ?, dates_checked_at = ?, official_event = ?, official_event_at = ?, spain_event_at = ?
  WHERE id = ?`;

export function movieDateStateFromRow(row: Row): MovieDateState {
  return {
    officialDate: text(row.official_date),
    spainDate: text(row.spain_date),
    pendingOfficialDate: text(row.pending_official_date),
    pendingSpainDate: text(row.pending_spain_date),
    pendingOfficialSince: text(row.pending_official_since),
    pendingSpainSince: text(row.pending_spain_since),
    checkedAt: text(row.dates_checked_at),
    officialEvent: text(row.official_event) as MovieDateEventKind | null,
    officialEventAt: text(row.official_event_at),
    spainEventAt: text(row.spain_event_at),
  };
}

export function movieDateParams(movieId: number, state: MovieDateState): SqlValue[] {
  return [
    state.officialDate,
    state.spainDate,
    state.pendingOfficialDate,
    state.pendingSpainDate,
    state.pendingOfficialSince,
    state.pendingSpainSince,
    state.checkedAt,
    state.officialEvent,
    state.officialEventAt,
    state.spainEventAt,
    movieId,
  ];
}
