import type { NextEpisode } from '@metrack/domain';
import { bumpCatalogVersionIfRowChanges } from './catalogVersionSql.js';
import type { RowValues } from './RowValues.js';
import type { SqlStatement } from './SqlStatement.js';

export const SELECT_DUE_SERIES_SQL = `SELECT sr.id AS series_id, sr.tmdb_id,
    EXISTS (
      SELECT 1 FROM series_entry g WHERE g.series_id = sr.id AND COALESCE(g.tmdb_episode_group, '') <> ''
    ) AS other_orderings
  FROM series sr
  WHERE sr.tmdb_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM series_entry e WHERE e.series_id = sr.id)
    AND (sr.catalog_refresh_at IS NULL OR sr.catalog_refresh_at <= ?)
  ORDER BY sr.catalog_refresh_at IS NOT NULL, sr.catalog_refresh_at, sr.id
  LIMIT ?`;

export const SELECT_REFRESHABLE_SEASONS_SQL = `SELECT s.id, s.number, s.tmdb_season_number,
    (SELECT MIN(e.user_id) FROM season_entry e WHERE e.season_id = s.id) AS tracked_by,
    c.season_id, c.episodes, c.source, c.fetched_at, c.complete, c.refill
  FROM season s
  LEFT JOIN season_episodes c ON c.season_id = s.id
  WHERE s.series_id = ? AND s.episode_group = ''
  ORDER BY s.number`;

/**
 * The statements that record a series check: the catalog version bump when the next episode changes (none when it
 * is not written) followed by the update itself.
 */
export function markCheckedStatements(
  seriesId: number,
  checkedAt: string,
  dueAt: string,
  nextEpisode: NextEpisode | null | undefined,
): SqlStatement[] {
  const values: RowValues = { catalog_refresh_at: dueAt };
  if (nextEpisode !== undefined) {
    values.next_episode_season = nextEpisode?.seasonNumber ?? null;
    values.next_episode_number = nextEpisode?.episodeNumber ?? null;
    values.next_episode_air_date = nextEpisode?.airDate ?? null;
    values.next_episode_name = nextEpisode?.name ?? null;
    values.next_episode_checked_at = checkedAt;
  }
  const bump = bumpCatalogVersionIfRowChanges('series', seriesId, values);
  const columns = Object.keys(values);
  return [
    ...(bump ? [bump] : []),
    {
      sql: `UPDATE series SET ${columns.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`,
      params: [...columns.map((column) => values[column] ?? null), seriesId],
    },
  ];
}
