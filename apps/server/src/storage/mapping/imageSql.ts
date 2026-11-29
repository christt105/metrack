import { IMAGE_COLUMNS } from '../../images/imageColumns.js';
import { imageRef } from '../../images/imageRef.js';

export const REVIEW_TABLES = [
  'movie_entry',
  'series_entry',
  'season_entry',
  'videogame_entry',
  'book_entry',
];

/** Selects one row when a shared, unowned catalog row shows the image ref in the given column. */
export function catalogShowsSql(table: string, column: string): string {
  const owner =
    table === 'season'
      ? 'EXISTS (SELECT 1 FROM series WHERE series.id = season.series_id AND series.owner_id IS NULL)'
      : 'owner_id IS NULL';
  return `SELECT 1 FROM ${table} WHERE ${column} = ? AND ${owner} LIMIT 1`;
}

/** User columns holding one image reference outright. */
export const USER_IMAGE_REFERENCES: readonly { table: string; column: string }[] = [
  { table: 'user_setting', column: 'public_avatar' },
];

/** User columns holding free text that may embed image references. */
export const USER_IMAGE_TEXTS: readonly { table: string; column: string }[] = [
  { table: 'user_setting', column: 'public_about' },
];

/** Selects every reference stored in a user column as `ref`. */
export function userReferenceSql({ table, column }: { table: string; column: string }): string {
  return `SELECT ${column} AS ref FROM ${table} WHERE ${column} IS NOT NULL`;
}

/**
 * Selects the stored images other users keep in their own entry as the given cover or banner of one
 * catalog row, minus the ones the requesting user owns and the ones nobody owns (provider copies). Binds the catalog id, the requesting user twice.
 */
export function sharedImagesSql(table: string, column: string): string {
  if (!IMAGE_COLUMNS.some((c) => c.table === table && c.column === column)) {
    throw new Error(`${table}.${column} holds no image`);
  }
  const prefix = imageRef('');
  return `SELECT image.* FROM image
     WHERE image.hash IN (
       SELECT substr(json_extract(overrides, '$.${column}'), ${prefix.length + 1}) FROM ${table}_entry
       WHERE ${table}_id = ? AND user_id <> ? AND json_extract(overrides, '$.${column}') LIKE '${prefix}%'
     )
       AND EXISTS (SELECT 1 FROM image_owner WHERE image_owner.hash = image.hash)
       AND NOT EXISTS (SELECT 1 FROM image_owner WHERE image_owner.hash = image.hash AND image_owner.user_id = ?)
     ORDER BY image.created_at, image.hash`;
}

/**
 * Selects one row when an entry of the same catalog row as one of the requesting user's own entries, that
 * entry included, shows the image ref in the given column. Binds the requesting user, then the ref.
 */
export function sharedWithSql(table: string, column: string): string {
  return `SELECT 1 FROM ${table}_entry mine
     JOIN ${table}_entry other ON other.${table}_id = mine.${table}_id
     WHERE mine.user_id = ? AND json_extract(other.overrides, '$.${column}') = ?
     LIMIT 1`;
}

/** Selects the stored images the given user's own entry keeps as the column. Binds the user. */
export function referencedByUserSql(table: string, column: string): string {
  const prefix = imageRef('');
  return `SELECT image.* FROM image
     WHERE image.hash IN (
       SELECT substr(json_extract(overrides, '$.${column}'), ${prefix.length + 1}) FROM ${table}_entry
       WHERE user_id = ? AND json_extract(overrides, '$.${column}') LIKE '${prefix}%'
     )`;
}
