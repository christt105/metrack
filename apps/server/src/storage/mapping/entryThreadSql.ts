import { COMMENT_LIMITS, type ActivityCollection } from '@metrack/domain';
import { visibleOwnerSql } from './entryVisibilitySql.js';

const COMMENT_COLUMNS = `c.id, c.author_id, c.body, c.created_at, c.edited_at, a.name AS author_name,
  a.deletion_requested_at IS NOT NULL AS author_leaving,
  CASE WHEN s.public_page = 1 AND a.deletion_requested_at IS NULL THEN a.handle END AS author_handle,
  s.public_avatar AS author_avatar`;

const AUTHOR_JOINS = `LEFT JOIN user a ON a.id = c.author_id
  LEFT JOIN user_setting s ON s.user_id = a.id`;

/**
 * One row per comment of a visible entry, oldest first, each with the owner, the reaction counts and the viewer's
 * reaction; a visible entry without comments answers one row without a comment, a hidden one answers none. Binds
 * the item id, the viewer, the item id, the viewer, the handle, the item id and the item id.
 */
export function threadSql(collection: ActivityCollection): string {
  const owner = visibleOwnerSql(
    collection,
    'handle',
    `u.id, u.name, u.handle, settings.public_avatar AS avatar, settings.language,
    (SELECT json_group_object(emoji, amount) FROM (
      SELECT r.emoji, COUNT(*) AS amount FROM reaction r JOIN user ra ON ra.id = r.author_id
      WHERE r.owner_id = u.id AND r.collection = '${collection}' AND r.item_id = ?
        AND (ra.deletion_requested_at IS NULL OR ra.id = ?)
      GROUP BY r.emoji
    )) AS reactions,
    (SELECT r.emoji FROM reaction r WHERE r.owner_id = u.id AND r.collection = '${collection}'
      AND r.item_id = ? AND r.author_id = ?) AS my_reaction`,
  );
  return `WITH target AS MATERIALIZED (${owner})
  SELECT target.id AS owner_id, target.name AS owner_name, target.handle AS owner_handle,
    target.avatar AS owner_avatar, target.language, target.reactions, target.my_reaction, ${COMMENT_COLUMNS}
  FROM target LEFT JOIN comment c ON c.owner_id = target.id AND c.collection = '${collection}' AND c.item_id = ?
  ${AUTHOR_JOINS}
  ORDER BY c.created_at, c.id`;
}

export const COMMENT_SQL = `SELECT c.owner_id, c.collection, c.item_id, ${COMMENT_COLUMNS}
  FROM comment c ${AUTHOR_JOINS} WHERE c.id = ?`;

/**
 * Adds a comment to a visible entry while its author is under the hourly limit. Binds the item id, the author,
 * the body, the time, the handle, the item id, the author and the start of the hour.
 */
export function addCommentSql(collection: ActivityCollection): string {
  return `INSERT INTO comment (owner_id, collection, item_id, author_id, body, created_at)
  SELECT target.id, '${collection}', ?, ?, ?, ? FROM (${visibleOwnerSql(collection, 'handle')}) target
  WHERE (SELECT COUNT(*) FROM (
    SELECT 1 FROM comment WHERE author_id = ? AND created_at > ? LIMIT ${COMMENT_LIMITS.perHour}
  )) < ${COMMENT_LIMITS.perHour}
  RETURNING id`;
}

/** Binds the body, the time, the comment, its author, the owner and the item id. */
export function editCommentSql(collection: ActivityCollection): string {
  return `UPDATE comment SET body = ?, edited_at = ?
  WHERE id = ? AND author_id = ? AND owner_id IN (${visibleOwnerSql(collection, 'id')})
  RETURNING id`;
}

/** Binds the comment, the viewer twice, the owner and the item id. */
export function deleteCommentSql(collection: ActivityCollection): string {
  return `DELETE FROM comment
  WHERE id = ? AND (author_id = ? OR owner_id = ?) AND owner_id IN (${visibleOwnerSql(collection, 'id')})
  RETURNING id`;
}

/** Leaves or changes a reaction. Binds the item id, the author, the emoji, the time, the handle and the item id. */
export function setReactionSql(collection: ActivityCollection): string {
  return `INSERT INTO reaction (owner_id, collection, item_id, author_id, emoji, created_at)
  SELECT target.id, '${collection}', ?, ?, ?, ? FROM (${visibleOwnerSql(collection, 'handle')}) target WHERE true
  ON CONFLICT (owner_id, collection, item_id, author_id) DO UPDATE SET emoji = excluded.emoji
  RETURNING owner_id`;
}

/** Binds the item id, the author, the handle and the item id. */
export function clearReactionSql(collection: ActivityCollection): string {
  return `DELETE FROM reaction WHERE collection = '${collection}' AND item_id = ? AND author_id = ?
    AND owner_id = (${visibleOwnerSql(collection, 'handle')})`;
}

export const COMMENT_EXPORT_SQL = `SELECT id, owner_id, collection, item_id, body, created_at, edited_at FROM comment
  WHERE author_id = ? ORDER BY created_at, id`;
export const REACTION_EXPORT_SQL = `SELECT owner_id, collection, item_id, emoji, created_at FROM reaction
  WHERE author_id = ? ORDER BY owner_id, collection, item_id`;

/** What hangs from an entry others can see, each binding its owner and the item id. */
export function entryFeedbackDeletes(collection: ActivityCollection): string[] {
  return ['comment', 'reaction'].map(
    (table) =>
      `DELETE FROM ${table} WHERE owner_id = ? AND collection = '${collection}' AND item_id = ?`,
  );
}
