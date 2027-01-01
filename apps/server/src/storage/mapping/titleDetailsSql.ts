import type { TitleDetails } from '../repositories/TitleDetails.js';
import type { RowValues } from './RowValues.js';
import type { SqlStatement } from './SqlStatement.js';

export const SELECT_MOVIES_MISSING_DETAILS_SQL = `SELECT id, tmdb_id, runtime IS NULL AS runtime_missing FROM movie
  WHERE tmdb_id IS NOT NULL AND (runtime IS NULL OR original_language IS NULL) ORDER BY id LIMIT ?`;

export const SELECT_SERIES_MISSING_DETAILS_SQL = `SELECT id, tmdb_id FROM series
  WHERE tmdb_id IS NOT NULL AND original_language IS NULL ORDER BY id LIMIT ?`;

export function titleDetailsValues(details: TitleDetails): RowValues {
  return {
    ...(details.originalLanguage === undefined
      ? {}
      : { original_language: details.originalLanguage }),
    ...(details.runtime === undefined ? {} : { runtime: details.runtime }),
  };
}

export function updateTitleDetails(
  table: 'movie' | 'series',
  id: number,
  values: RowValues,
): SqlStatement {
  const columns = Object.keys(values);
  return {
    sql: `UPDATE ${table} SET ${columns.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`,
    params: [...columns.map((column) => values[column] ?? null), id],
  };
}
