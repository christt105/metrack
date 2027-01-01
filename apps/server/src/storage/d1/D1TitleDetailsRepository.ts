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
import type { D1Database } from './D1Database.js';
import { queryAll, statement } from './d1Query.js';

export class D1TitleDetailsRepository implements TitleDetailsRepository {
  constructor(private readonly db: D1Database) {}

  async listMissing(limit: number): Promise<MissingTitleDetails[]> {
    const movies = (await queryAll(this.db, SELECT_MOVIES_MISSING_DETAILS_SQL, limit)).map((row) =>
      missingTitleDetailsFromRow('movie', row),
    );
    if (movies.length >= limit) return movies;
    const series = await queryAll(
      this.db,
      SELECT_SERIES_MISSING_DETAILS_SQL,
      limit - movies.length,
    );
    return [...movies, ...series.map((row) => missingTitleDetailsFromRow('series', row))];
  }

  async set(type: MissingTitleDetails['type'], id: number, details: TitleDetails): Promise<void> {
    const values = titleDetailsValues(details);
    const bump = bumpCatalogVersionIfRowChanges(type, id, values);
    const update = updateTitleDetails(type, id, values);
    await this.db.batch([
      ...(bump ? [statement(this.db, bump.sql, bump.params)] : []),
      statement(this.db, update.sql, update.params),
    ]);
  }
}
