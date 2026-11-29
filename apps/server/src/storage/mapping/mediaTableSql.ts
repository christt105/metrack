import type { MediaTableSpec } from './MediaTableSpec.js';
import type { RowValues } from './RowValues.js';
import type { SqlStatement } from './SqlStatement.js';
import type { SqlValue } from './SqlValue.js';

function selectEntryColumns(spec: MediaTableSpec<{ id: number }>): string {
  return [
    ...spec.entryColumns.map((column) => `e.${column}`),
    ...(spec.entryDefaultsFromCatalog ?? []).map((column) => `e.${column} AS entry_${column}`),
  ].join(', ');
}

/** The user's entities joined to their entry; binds the user id first. Callers append a `WHERE`. */
export function selectMedia(spec: MediaTableSpec<{ id: number }>): string {
  const entry = selectEntryColumns(spec);
  return `SELECT c.*, ${entry}, e.overrides AS overrides FROM ${spec.table} c
      JOIN ${spec.table}_entry e ON e.${spec.table}_id = c.id AND e.user_id = ?`;
}

/** Every user's entry of the catalog rows, with the entry's user id; callers append a `WHERE`. */
export function selectEntries(spec: MediaTableSpec<{ id: number }>): string {
  const entry = selectEntryColumns(spec);
  return `SELECT c.*, ${entry}, e.overrides AS overrides, e.user_id AS entry_user_id FROM ${spec.table} c
      JOIN ${spec.table}_entry e ON e.${spec.table}_id = c.id`;
}

/** The column prefixed with the alias of the table that holds it. */
export function qualifyColumn(spec: MediaTableSpec<{ id: number }>, column: string): string {
  return `${spec.entryColumns.includes(column) ? 'e' : 'c'}.${column}`;
}

function catalogParameter(
  spec: MediaTableSpec<{ id: number }>,
  row: RowValues,
  column: string,
): [string, SqlValue] {
  const value = row[column] ?? null;
  const fallback = spec.catalogDefault;
  if (value === null && fallback?.column === column) {
    return [fallback.sql, row[fallback.sourceColumn] ?? null];
  }
  return ['?', value];
}

/** The lookup of a catalog row by one of its keys, if all of its values are available. */
export function findCatalog(
  spec: MediaTableSpec<{ id: number }>,
  columns: readonly string[],
  row: RowValues,
): SqlStatement | undefined {
  const args = columns.map((column) => catalogParameter(spec, row, column));
  if (args.some(([, value]) => value === null)) return undefined;
  const where = columns.map((column, index) => `${column} = ${args[index]![0]}`).join(' AND ');
  return {
    sql: `SELECT id FROM ${spec.table} WHERE ${where}`,
    params: args.map(([, value]) => value),
  };
}

export function insertSql(
  table: string,
  columns: readonly string[],
  marks = columns.map(() => '?'),
): string {
  return `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${marks.join(', ')})`;
}

export function insertCatalog(spec: MediaTableSpec<{ id: number }>, row: RowValues): SqlStatement {
  const columns = Object.keys(row);
  const args = columns.map((column) => catalogParameter(spec, row, column));
  return {
    sql: insertSql(
      spec.table,
      columns,
      args.map(([mark]) => mark),
    ),
    params: args.map(([, value]) => value),
  };
}

export function insertEntry(
  spec: MediaTableSpec<{ id: number }>,
  entry: RowValues,
  userId: number,
  catalogId?: number,
): SqlStatement {
  const table = spec.table;
  const defaults = spec.entryDefaultsFromCatalog ?? [];
  const values = Object.entries(entry).filter(([column]) => !defaults.includes(column));
  const columns = ['user_id', `${table}_id`, ...values.map(([column]) => column), ...defaults];
  const insert = `INSERT INTO ${table}_entry (${columns.join(', ')})`;
  const id = catalogId === undefined ? 'last_insert_rowid()' : '?';
  const idParams = catalogId === undefined ? [] : [catalogId];
  const params = values.map(([, value]) => value);
  const marks = values.map(() => '?');
  if (defaults.length === 0) {
    return {
      sql: insertSql(`${table}_entry`, columns, ['?', id, ...marks]),
      params: [userId, ...idParams, ...params],
    };
  }
  const select = ['?', 'id', ...marks, ...defaults].join(', ');
  return {
    sql: `${insert} SELECT ${select} FROM ${table} WHERE id = ${id}`,
    params: [userId, ...params, ...idParams],
  };
}

/** Most ids one `IN` list binds, under D1's limit of 100 bound parameters per query. */
export const MAX_IDS_PER_QUERY = 90;

/** `?` placeholders for an `IN` list of this many values. */
export function placeholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}
