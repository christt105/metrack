import type { DueRelease } from '../repositories/DueRelease.js';
import type { ReleaseCheckRepository } from '../repositories/ReleaseCheckRepository.js';
import type { D1Database } from './D1Database.js';
import { queryAll } from './d1Query.js';

function dueTitles(kind: 'series' | 'movie'): string {
  const group = kind === 'series' ? 'e.tmdb_episode_group' : 'NULL';
  return `
  SELECT e.user_id AS user_id, '${kind}' AS subject_type, t.id AS subject_id, t.tmdb_id AS tmdb_id,
         t.title AS title, ${group} AS episode_group, c.next_check_at AS next_check_at
    FROM ${kind}_entry e
    JOIN ${kind} t ON t.id = e.${kind}_id
    JOIN user_setting s ON s.user_id = e.user_id AND s.ntfy_topic IS NOT NULL AND s.ntfy_topic <> ''
    LEFT JOIN release_check c
      ON c.user_id = e.user_id AND c.subject_type = '${kind}' AND c.subject_id = t.id
   WHERE e.follow = 1 AND t.tmdb_id IS NOT NULL
     AND (c.next_check_at IS NULL OR c.next_check_at <= ?1)`;
}

/** Reads which followed titles are due from the D1-only `release_check` table. */
export class D1ReleaseCheckRepository implements ReleaseCheckRepository {
  constructor(private readonly db: D1Database) {}

  async due(now: string, limit: number): Promise<DueRelease[]> {
    const rows = await queryAll(
      this.db,
      `${dueTitles('series')}
       UNION ALL
       ${dueTitles('movie')}
       ORDER BY next_check_at NULLS FIRST, user_id, subject_type, subject_id
       LIMIT ?2`,
      now,
      limit,
    );
    return rows.map((row) => ({
      userId: Number(row.user_id),
      subjectType: row.subject_type === 'movie' ? 'movie' : 'series',
      subjectId: Number(row.subject_id),
      tmdbId: Number(row.tmdb_id),
      title: String(row.title),
      episodeGroup: row.episode_group === null ? null : String(row.episode_group),
    }));
  }
}
