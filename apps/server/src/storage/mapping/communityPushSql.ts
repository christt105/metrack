import type { ActivityCollection } from '@metrack/domain';
import {
  ACTIVITY_COLUMNS,
  ACTIVITY_JOINS,
  field,
  VISIBLE_ACTIVITY_SQL,
  VISIBLE_PERSON_SQL,
} from './communitySql.js';
import { publishedEntrySql } from './entryVisibilitySql.js';

export const FEEDBACK_LIMIT = 100;
export const FEEDBACK_BODY_LENGTH = 300;
export const PUSH_ACTIVITY_LIMIT = 200;
export const PUSH_NAMED_TITLES = 2;
export const PUSH_NAMED_PEOPLE = 2;

/**
 * The comments and reactions to tell the user who has waited longest. The owner of an entry has a mark per comment
 * and reaction; whoever commented before on someone else's entry has one mark of their own for all of them. Binds
 * the time after which something still counts.
 */
export const NEXT_FEEDBACK_SQL = `WITH recipient AS MATERIALIZED (
    SELECT u.id, s.language, COALESCE(s.thread_notified_at, '') AS thread_mark
    FROM (SELECT DISTINCT user_id FROM push_subscription) device
    JOIN user u ON u.id = device.user_id
    LEFT JOIN user_setting s ON s.user_id = u.id
    WHERE COALESCE(s.comment_alerts, 1) = 1 AND u.deletion_requested_at IS NULL
  ), due AS MATERIALIZED (
    SELECT r.id AS user_id, r.language, r.thread_mark, 'comment' AS kind, c.id AS comment_id, c.owner_id, c.collection, c.item_id,
      c.author_id, substr(c.body, 1, ${FEEDBACK_BODY_LENGTH}) AS body, NULL AS emoji, c.created_at
    FROM recipient r CROSS JOIN comment c ON c.owner_id = r.id
    WHERE c.notified_at IS NULL AND c.created_at > ?1 AND c.author_id <> r.id
    UNION ALL
    SELECT r.id, r.language, r.thread_mark, 'reaction', NULL, x.owner_id, x.collection, x.item_id, x.author_id, NULL, x.emoji,
      x.created_at
    FROM recipient r CROSS JOIN reaction x ON x.owner_id = r.id
    WHERE x.notified_at IS NULL AND x.created_at > ?1 AND x.author_id <> r.id
    UNION ALL
    SELECT r.id, r.language, r.thread_mark, 'thread', c.id, c.owner_id, c.collection, c.item_id, c.author_id,
      substr(c.body, 1, ${FEEDBACK_BODY_LENGTH}), NULL, c.created_at
    FROM comment c CROSS JOIN recipient r
    WHERE c.created_at > ?1 AND c.created_at > r.thread_mark AND r.id <> c.owner_id AND r.id <> c.author_id
      AND EXISTS (
        SELECT 1 FROM comment mine WHERE mine.owner_id = c.owner_id AND mine.collection = c.collection
          AND mine.item_id = c.item_id AND mine.created_at < c.created_at AND mine.author_id = r.id
      )
  ), shown AS MATERIALIZED (
    SELECT due.*, u.name AS owner_name, u.handle AS owner_handle, author.name AS author_name
    FROM due CROSS JOIN user u ON u.id = due.owner_id
    JOIN user_setting settings ON settings.user_id = u.id
    JOIN user author ON author.id = due.author_id
    WHERE ${VISIBLE_PERSON_SQL} AND author.deletion_requested_at IS NULL AND ${publishedEntrySql('due')}
  )
  SELECT * FROM shown
  WHERE user_id = (SELECT user_id FROM shown ORDER BY created_at, user_id LIMIT 1)
  ORDER BY created_at, comment_id LIMIT ${FEEDBACK_LIMIT}`;

/** Binds the owner and the item id. */
export function entryTitleSql(collection: ActivityCollection): string {
  const columns = `${field('c', 'e', 'title')} AS title, ${field('c', 'e', 'cover')} AS cover`;
  if (collection === 'season') {
    return `SELECT ${columns}, sn.number AS season FROM season sn
      JOIN series_entry e ON e.series_id = sn.series_id AND e.user_id = ?1
      JOIN series c ON c.id = sn.series_id WHERE sn.id = ?2`;
  }
  return `SELECT ${columns}, NULL AS season FROM ${collection}_entry e
    JOIN ${collection} c ON c.id = e.${collection}_id WHERE e.user_id = ?1 AND e.${collection}_id = ?2`;
}

/** Binds the time and a JSON list of comments. Returns the ones nobody had claimed. */
export const CLAIM_COMMENTS_SQL = `UPDATE comment SET notified_at = ?
  WHERE id IN (SELECT value FROM json_each(?)) AND notified_at IS NULL RETURNING id AS comment_id`;

/**
 * Binds the time, the owner and a JSON list of collection, item id and author. Returns the reactions nobody had
 * claimed.
 */
export const CLAIM_REACTIONS_SQL = `UPDATE reaction SET notified_at = ? WHERE owner_id = ? AND notified_at IS NULL
  AND (collection, item_id, author_id) IN (SELECT value ->> 0, value ->> 1, value ->> 2 FROM json_each(?))
  RETURNING collection, item_id, author_id`;

/** Binds the user, the new mark and the mark that was read. Returns a row only if nobody moved it since. */
export const CLAIM_THREADS_SQL = `INSERT INTO user_setting (user_id, thread_notified_at) VALUES (?1, ?2)
  ON CONFLICT (user_id) DO UPDATE SET thread_notified_at = excluded.thread_notified_at
  WHERE COALESCE(user_setting.thread_notified_at, '') = ?3 RETURNING user_id`;

/**
 * The activity to tell the first user who has any due. A person counts only once they have added nothing for a while,
 * so everything up to now goes together and marking them leaves nothing behind. It returns only what the notification
 * names, with the totals in every row: the rows of the first titles when it is about one person, and one row for each
 * of the first people otherwise. Binds `oldest`, `settled`, `personBefore`, `userBefore` and `today`.
 */
export const NEXT_ACTIVITY_SQL = `WITH pair AS MATERIALIZED (
    SELECT f.follower_id, f.followee_id, s.language, COALESCE(s.community_notified_at, '') AS user_mark,
      MAX(COALESCE(f.notified_at, f.created_at), ?1) AS since
    FROM (SELECT DISTINCT user_id FROM push_subscription) device
    JOIN follow f ON f.follower_id = device.user_id
    LEFT JOIN user_setting s ON s.user_id = f.follower_id
    WHERE f.notify = 1 AND COALESCE(s.community_alerts, 1) = 1
      AND COALESCE(f.notified_at, '') <= ?3 AND COALESCE(s.community_notified_at, '') <= ?4
      AND NOT EXISTS (
        SELECT 1 FROM activity latest WHERE latest.user_id = f.followee_id AND latest.updated_at > ?2
          AND latest.suppressed = 0
      )
  ), due AS MATERIALIZED (
    SELECT ${ACTIVITY_COLUMNS}, pair.follower_id, pair.language, pair.user_mark
    FROM pair CROSS JOIN activity a ON a.user_id = pair.followee_id AND a.updated_at > pair.since
    ${ACTIVITY_JOINS}
    WHERE a.day <= ?5 AND ${VISIBLE_ACTIVITY_SQL}
  ), told AS MATERIALIZED (
    SELECT *, CASE WHEN series_id IS NULL THEN collection || '-' || item_id ELSE 'series-' || series_id END AS title_key,
      ROW_NUMBER() OVER (ORDER BY day DESC, updated_at DESC, id DESC) AS position
    FROM due WHERE follower_id = (SELECT MIN(follower_id) FROM due)
    ORDER BY position LIMIT ${PUSH_ACTIVITY_LIMIT}
  ), person AS MATERIALIZED (
    SELECT user_id, MIN(position) AS position FROM told GROUP BY user_id ORDER BY 2
  ), title AS MATERIALIZED (
    SELECT title_key, MIN(position) AS position FROM told GROUP BY title_key ORDER BY 2
  ), total AS MATERIALIZED (
    SELECT COUNT(*) AS person_count, json_group_array(user_id) AS followee_ids,
      (SELECT COUNT(*) FROM title) AS title_count
    FROM person
  )
  SELECT told.follower_id, told.language, told.user_mark, told.user_id, told.name, told.handle, told.kind,
    told.collection, told.item_id, told.series_id, told.season_number, told.title, told.cover, told.episode_count,
    told.episodes, total.person_count, total.followee_ids, total.title_count
  FROM told CROSS JOIN total
  WHERE CASE WHEN total.person_count = 1
    THEN told.title_key IN (SELECT title_key FROM title ORDER BY position LIMIT ${PUSH_NAMED_TITLES})
    ELSE told.position IN (SELECT position FROM person ORDER BY position LIMIT ${PUSH_NAMED_PEOPLE})
  END
  ORDER BY told.position`;

/**
 * Marks the people followed, unless `CLAIM_ACTIVITY_SQL`, which must follow in the same transaction, is going to
 * refuse. Binds the user, the time, the mark that was read and a JSON list of the people.
 */
export const CLAIM_FOLLOWS_SQL = `UPDATE follow SET notified_at = ?2 WHERE follower_id = ?1
  AND followee_id IN (SELECT value FROM json_each(?4))
  AND COALESCE((SELECT community_notified_at FROM user_setting WHERE user_id = ?1), '') = ?3`;

/** Binds the user, the time and the mark that was read. Returns a row only if nobody moved it since. */
export const CLAIM_ACTIVITY_SQL = `INSERT INTO user_setting (user_id, community_notified_at) VALUES (?1, ?2)
  ON CONFLICT (user_id) DO UPDATE SET community_notified_at = excluded.community_notified_at
  WHERE COALESCE(user_setting.community_notified_at, '') = ?3 RETURNING user_id`;
