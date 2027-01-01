import type { Videogame } from '@metrack/domain';
import type { UserScope } from '../../users/UserScope.js';
import {
  inheritParentStatement,
  linkDlcsStatement,
  shareParentStatements,
} from '../mapping/sharedParentSql.js';
import { videogameTable } from '../mapping/videogameTable.js';
import type { VideogameRepository } from '../repositories/VideogameRepository.js';
import type { D1Database } from './D1Database.js';
import type { CatalogSteamGame } from '../repositories/CatalogSteamGame.js';
import { execute, queryAll, statement } from './d1Query.js';
import { D1TableRepository } from './D1TableRepository.js';

export class D1VideogameRepository
  extends D1TableRepository<Videogame>
  implements VideogameRepository
{
  constructor(db: D1Database, scope: UserScope) {
    super(db, scope, videogameTable);
  }

  async findByIgdbId(igdbId: number): Promise<Videogame | undefined> {
    return this.findOneBy('igdb_id', igdbId);
  }

  async listCatalogSteamGames(): Promise<CatalogSteamGame[]> {
    const rows = await queryAll(
      this.db,
      'SELECT steam_appid, igdb_id, title FROM videogame WHERE steam_appid IS NOT NULL AND igdb_id IS NOT NULL',
    );
    return rows.map((row) => ({
      steamAppId: String(row.steam_appid),
      igdbId: Number(row.igdb_id),
      title: String(row.title),
    }));
  }

  async findBySteamAppId(steamAppId: string): Promise<Videogame | undefined> {
    return this.findOneBy('steam_appid', steamAppId);
  }

  async listDlcs(parentId: number): Promise<Videogame[]> {
    return this.where(
      'e.parent_id = ? ORDER BY c.release_date IS NULL, c.release_date, c.id',
      parentId,
    );
  }

  async listUnlinkedDlcsOf(baseId: number, parentIgdbId: number | null): Promise<Videogame[]> {
    return this.where(
      'e.parent_id IS NULL AND (c.shared_parent_id = ? OR c.parent_igdb_id = ?) ORDER BY c.id',
      baseId,
      parentIgdbId,
    );
  }

  async shareParent(id: number, parentId: number): Promise<void> {
    await this.db.batch(
      shareParentStatements(id, parentId, this.scope.userId()).map(({ sql, params }) =>
        statement(this.db, sql, params),
      ),
    );
  }

  async linkDlcs(baseId: number, parentIgdbId: number): Promise<void> {
    const { sql, params } = linkDlcsStatement(baseId, parentIgdbId, this.scope.userId());
    await execute(this.db, sql, ...params);
  }

  async inheritParent(id: number): Promise<void> {
    const { sql, params } = inheritParentStatement(id, this.scope.userId());
    await execute(this.db, sql, ...params);
  }
}
