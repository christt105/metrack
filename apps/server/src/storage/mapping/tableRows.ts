import type { UpdateOptions } from '../repositories/UpdateOptions.js';
import { episodeWatchVersionGuard } from './episodeWatchVersionGuard.js';
import type { MediaTableSpec } from './MediaTableSpec.js';
import type { Row } from './Row.js';
import type { RowValues } from './RowValues.js';
import type { SqlStatement } from './SqlStatement.js';
import type { SqlValue } from './SqlValue.js';

/** Splits mapped columns into those of the catalog row and those of the user's entry. */
export function splitRow(
  entryColumns: ReadonlySet<string>,
  values: RowValues,
  entryDefaultsFromCatalog: readonly string[] = [],
): { catalog: RowValues; entry: RowValues } {
  const catalog: RowValues = {};
  const entry: RowValues = {};
  for (const [column, value] of Object.entries(values)) {
    (entryColumns.has(column) ? entry : catalog)[column] = value;
  }
  for (const column of entryDefaultsFromCatalog) {
    const alias = `entry_${column}`;
    entry[column] = catalog[alias] ?? null;
    delete catalog[alias];
  }
  return { catalog, entry };
}

export function changedColumns(before: Row, after: RowValues): string[] {
  return Object.keys(after).filter(
    (column) => (after[column] ?? null) !== (before[column] ?? null),
  );
}

/** The values that differ from the stored row. */
export function changedValues(before: Row, after: RowValues): RowValues {
  return Object.fromEntries(
    changedColumns(before, after).map((column) => [column, after[column] ?? null]),
  );
}

/** A condition that holds while the columns still have the values they had in the stored row. */
export function unchangedSince(before: Row, columns: readonly string[]): SqlStatement {
  return {
    sql: columns.map((column) => `${column} IS ?`).join(' AND '),
    params: columns.map((column) => (before[column] ?? null) as SqlValue),
  };
}

export function unchangedEntry(spec: MediaTableSpec<{ id: number }>, row: Row): SqlStatement {
  const defaults = spec.entryDefaultsFromCatalog ?? [];
  const entry = { ...row };
  for (const column of defaults) entry[column] = row[`entry_${column}`];
  return unchangedSince(entry, [...spec.entryColumns, ...defaults, 'overrides']);
}

export function entryWriteCondition(
  spec: MediaTableSpec<{ id: number }>,
  row: Row,
  userId: number,
  options: UpdateOptions,
): SqlStatement | undefined {
  const conditions: SqlStatement[] = [];
  if (options.recordActivity) conditions.push(unchangedEntry(spec, row));
  if (options.expectedWatches) {
    const { seriesId, version } = options.expectedWatches;
    conditions.push(episodeWatchVersionGuard(userId, seriesId, version));
  }
  if (conditions.length === 0) return undefined;
  return {
    sql: conditions.map(({ sql }) => sql).join(' AND '),
    params: conditions.flatMap(({ params }) => params),
  };
}

export function assignments(values: RowValues): string {
  return Object.keys(values)
    .map((column) => `${column} = ?`)
    .join(', ');
}

export function withoutId<T extends { id: number }>(entity: T): Omit<T, 'id'> {
  const rest: Partial<T> = { ...entity };
  delete rest.id;
  return rest as Omit<T, 'id'>;
}

export function parseOverrides(value: unknown): Record<string, unknown> {
  return JSON.parse(String(value)) as Record<string, unknown>;
}

/** Whether the catalog values carry at least one complete key. */
export function hasKey(spec: MediaTableSpec<{ id: number }>, catalog: RowValues): boolean {
  return spec.catalogKeys.some((columns) =>
    columns.every((column) => catalog[column] !== null && catalog[column] !== undefined),
  );
}

/** The catalog values of a new row, owned by the user when it is hand-added and keyless. */
export function ownedCatalog(
  spec: MediaTableSpec<{ id: number }>,
  catalog: RowValues,
  userId: number,
): RowValues {
  return spec.ownable && !hasKey(spec, catalog) ? { ...catalog, owner_id: userId } : catalog;
}

/** The catalog values to write, with the owner cleared once the row has a key and is shared. */
export function releasedCatalog(
  spec: MediaTableSpec<{ id: number }>,
  catalog: RowValues,
): RowValues {
  return spec.ownable && hasKey(spec, catalog) ? { ...catalog, owner_id: null } : catalog;
}

export function omitUnchangedOrdering(
  spec: MediaTableSpec<{ id: number }>,
  before: Row,
  catalog: RowValues,
  entry: RowValues,
): void {
  for (const column of spec.entryDefaultsFromCatalog ?? []) {
    if (entry[column] === before[`entry_${column}`]) delete entry[column];
    if (catalog[column] === before[column]) delete catalog[column];
  }
}
