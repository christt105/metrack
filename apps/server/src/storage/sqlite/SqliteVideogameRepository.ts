import type { DatabaseSync } from 'node:sqlite';
import type { Videogame } from '@metrack/domain';
import type { UserScope } from '../../users/UserScope.js';
import {
  inheritParentStatement,
  linkDlcsStatement,
  shareParentStatements,
} from '../mapping/sharedParentSql.js';
import { videogameTable } from '../mapping/videogameTable.js';
import type { VideogameRepository } from '../repositories/VideogameRepository.js';
import type { CatalogSteamGame } from '../repositories/CatalogSteamGame.js';
import { SqliteTableRepository } from './SqliteTableRepository.js';

export class SqliteVideogameRepository
  extends SqliteTableRepository<Videogame>
  implements VideogameRepository
{
  constructor(db: DatabaseSync, scope: UserScope) {
    super(db, scope, videogameTable);
  }

  async findByIgdbId(igdbId: number): Promise<Videogame | undefined> {
    return this.findOneBy('igdb_id', igdbId);
  }

  async listCatalogSteamGames(): Promise<CatalogSteamGame[]> {
    return this.db
      .prepare(
        'SELECT steam_appid, igdb_id, title FROM videogame WHERE steam_appid IS NOT NULL AND igdb_id IS NOT NULL',
      )
      .all()
      .map((row) => ({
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

  async linkDlcs(baseId: number, parentIgdbId: number): Promise<void> {
    const { sql, params } = linkDlcsStatement(baseId, parentIgdbId, this.scope.userId());
    this.db.prepare(sql).run(...params);
  }

  async shareParent(id: number, parentId: number): Promise<void> {
    this.atomically(() => {
      for (const { sql, params } of shareParentStatements(id, parentId, this.scope.userId())) {
        this.db.prepare(sql).run(...params);
      }
    });
  }

  async inheritParent(id: number): Promise<void> {
    const { sql, params } = inheritParentStatement(id, this.scope.userId());
    this.db.prepare(sql).run(...params);
  }
}
