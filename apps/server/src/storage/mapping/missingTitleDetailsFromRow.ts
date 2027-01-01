import type { MissingTitleDetails } from '../repositories/MissingTitleDetails.js';
import type { Row } from './Row.js';

export function missingTitleDetailsFromRow(
  type: MissingTitleDetails['type'],
  row: Row,
): MissingTitleDetails {
  return {
    type,
    id: Number(row.id),
    tmdbId: Number(row.tmdb_id),
    runtimeMissing: Number(row.runtime_missing ?? 0) === 1,
  };
}
