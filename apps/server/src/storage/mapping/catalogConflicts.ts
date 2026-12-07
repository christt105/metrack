import { CATALOG_BOOKKEEPING_COLUMNS } from './catalogVersionSql.js';
import type { RowValues } from './RowValues.js';
import { changedColumns } from './tableRows.js';

/**
 * The catalog columns where `expected`, the entity as a caller read it, no longer matches the stored row: the ones
 * where it differs both from the catalog value (`base`, without overrides) and from what the user sees (`merged`,
 * with them). Entry fields and the bookkeeping columns never count, and neither does an override added or changed
 * since the read while the catalog value stayed the one that was read.
 */
export function catalogConflicts<T>(
  catalogOf: (entity: Omit<T, 'id'>) => RowValues,
  base: Omit<T, 'id'>,
  merged: Omit<T, 'id'>,
  expected: Partial<T>,
): string[] {
  const read: Record<string, unknown> = { ...expected };
  delete read.id;
  const differs = (current: Omit<T, 'id'>): string[] =>
    changedColumns(catalogOf(current), catalogOf({ ...current, ...read }));
  const fromCatalog = new Set(differs(base));
  return differs(merged).filter(
    (column) => fromCatalog.has(column) && !CATALOG_BOOKKEEPING_COLUMNS.has(column),
  );
}
