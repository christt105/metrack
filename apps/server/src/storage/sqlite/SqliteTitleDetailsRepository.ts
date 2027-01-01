import type { DatabaseSync } from 'node:sqlite';
import { bumpCatalogVersionIfRowChanges } from '../mapping/catalogVersionSql.js';
import { missingTitleDetailsFromRow } from '../mapping/missingTitleDetailsFromRow.js';
import {
  SELECT_MOVIES_MISSING_DETAILS_SQL,
  SELECT_SERIES_MISSING_DETAILS_SQL,
  titleDetailsValues,
  updateTitleDetails,
} from '../mapping/titleDetailsSql.js';
import type { MissingTitleDetails } from '../repositories/MissingTitleDetails.js';
import type { TitleDetails } from '../repositories/TitleDetails.js';
import type { TitleDetailsRepository } from '../repositories/TitleDetailsRepository.js';

export class SqliteTitleDetailsRepository implements TitleDetailsRepository {
  constructor(private readonly db: DatabaseSync) {}

  async listMissing(limit: number): Promise<MissingTitleDetails[]> {
    const movies = this.db
      .prepare(SELECT_MOVIES_MISSING_DETAILS_SQL)
      .all(limit)
      .map((row) => missingTitleDetailsFromRow('movie', row));
    if (movies.length >= limit) return movies;
    const series = this.db
      .prepare(SELECT_SERIES_MISSING_DETAILS_SQL)
      .all(limit - movies.length)
      .map((row) => missingTitleDetailsFromRow('series', row));
    return [...movies, ...series];
  }

  async set(type: MissingTitleDetails['type'], id: number, details: TitleDetails): Promise<void> {
    const values = titleDetailsValues(details);
    const bump = bumpCatalogVersionIfRowChanges(type, id, values);
    if (bump) this.db.prepare(bump.sql).run(...bump.params);
    const update = updateTitleDetails(type, id, values);
    this.db.prepare(update.sql).run(...update.params);
  }
}
