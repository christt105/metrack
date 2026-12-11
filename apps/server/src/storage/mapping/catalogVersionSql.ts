import type { RowValues } from './RowValues.js';
import type { SqlStatement } from './SqlStatement.js';
import type { SqlValue } from './SqlValue.js';

/** Catalog columns that only record background work; no list or page shows them, so they never bump the version. */
export const CATALOG_BOOKKEEPING_COLUMNS: ReadonlySet<string> = new Set([
  'fetched_at',
  'metadata_hash',
  'next_episode_checked_at',
  'artwork_pending',
  'catalog_refresh_at',
]);

export const SELECT_CATALOG_VERSION_SQL = 'SELECT version FROM catalog_version WHERE id = 1';

/**
 * Raises the catalog version, creating its row on the first bump, when the condition holds. Placed before a write in
 * the same atomic batch, the condition sees the rows as they were before it.
 */
export function bumpCatalogVersionWhen(condition: string, params: SqlValue[] = []): SqlStatement {
  return {
    sql: `INSERT INTO catalog_version (id, version) SELECT 1, 1 WHERE ${condition}
      ON CONFLICT (id) DO UPDATE SET version = version + 1`,
    params,
  };
}

/** Raises the catalog version unconditionally, for a write that already reported changing rows. */
export const BUMP_CATALOG_VERSION: SqlStatement = bumpCatalogVersionWhen('1 = 1');

/**
 * The bump to run right before writing `values` to the catalog row `id` of `table`, in the same atomic write: it
 * raises the version only when a column other than the bookkeeping ones would get a different value, and, with a
 * `guard`, only when the row also matches the guard the write is conditioned on. Undefined when the values hold no
 * such column. The table and column names must be trusted constants.
 */
export function bumpCatalogVersionIfRowChanges(
  table: string,
  id: number,
  values: RowValues,
  guard?: SqlStatement,
): SqlStatement | undefined {
  const shown = Object.keys(values).filter((column) => !CATALOG_BOOKKEEPING_COLUMNS.has(column));
  if (shown.length === 0) return undefined;
  const differs = shown.map((column) => `${column} IS NOT ?`).join(' OR ');
  const guarded = guard ? ` AND ${guard.sql}` : '';
  return bumpCatalogVersionWhen(
    `EXISTS (SELECT 1 FROM ${table} WHERE id = ?${guarded} AND (${differs}))`,
    [id, ...(guard?.params ?? []), ...shown.map((column) => values[column] ?? null)],
  );
}
