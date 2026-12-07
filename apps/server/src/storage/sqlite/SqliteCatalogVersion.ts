import type { DatabaseSync } from 'node:sqlite';
import type { CatalogVersionSource } from '../../site/CatalogVersionSource.js';
import { SELECT_CATALOG_VERSION_SQL } from '../mapping/catalogVersionSql.js';

export class SqliteCatalogVersion implements CatalogVersionSource {
  constructor(private readonly db: DatabaseSync) {}

  async current(): Promise<number> {
    return Number(this.db.prepare(SELECT_CATALOG_VERSION_SQL).get()?.version ?? 0);
  }
}
