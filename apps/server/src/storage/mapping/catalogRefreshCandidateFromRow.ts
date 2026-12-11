import type { CatalogRefreshCandidate } from '../repositories/CatalogRefreshCandidate.js';
import type { Row } from './Row.js';

export function catalogRefreshCandidateFromRow(row: Row): CatalogRefreshCandidate {
  return {
    seriesId: Number(row.series_id),
    tmdbId: Number(row.tmdb_id),
    otherOrderings: Number(row.other_orderings) !== 0,
  };
}
