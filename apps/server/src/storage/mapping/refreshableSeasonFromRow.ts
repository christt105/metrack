import type { RefreshableSeason } from '../repositories/RefreshableSeason.js';
import type { Row } from './Row.js';
import { seasonEpisodesFromRow } from './seasonEpisodesFromRow.js';

export function refreshableSeasonFromRow(row: Row): RefreshableSeason {
  return {
    seasonId: Number(row.id),
    number: Number(row.number),
    tmdbSeasonNumber: row.tmdb_season_number == null ? null : Number(row.tmdb_season_number),
    catalog: row.season_id == null ? undefined : seasonEpisodesFromRow(row),
    trackedBy: row.tracked_by == null ? null : Number(row.tracked_by),
  };
}
