import type { CatalogCandidate } from '../repositories/CatalogCandidate.js';
import type { Row } from './Row.js';

export function candidateFromRow(row: Row): CatalogCandidate {
  const optional = (value: unknown): number | null => (value == null ? null : Number(value));
  return {
    seasonId: Number(row.season_id),
    seriesId: Number(row.series_id),
    number: Number(row.number),
    episodeGroup:
      typeof row.episode_group === 'string' && row.episode_group !== '' ? row.episode_group : null,
    tmdbSeasonNumber: optional(row.tmdb_season_number),
    episodeCount: optional(row.episode_count),
    seriesTmdbId: Number(row.series_tmdb_id),
  };
}
