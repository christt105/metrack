import type { ContentVersions } from '../../site/ContentVersions.js';
import type { LibraryVersion } from '../../site/LibraryVersion.js';
import type { D1Database } from './D1Database.js';
import { execute, queryFirst } from './d1Query.js';

export class D1ContentVersions implements ContentVersions {
  constructor(private readonly db: D1Database) {}

  async bump(userId: number): Promise<void> {
    await execute(
      this.db,
      'UPDATE user SET content_version = content_version + 1 WHERE id = ?',
      userId,
    );
  }

  async current(userId: number): Promise<number> {
    const row = await queryFirst(this.db, 'SELECT content_version FROM user WHERE id = ?', userId);
    return Number(row?.content_version ?? 0);
  }

  async library(userId: number): Promise<LibraryVersion> {
    const row = await queryFirst(
      this.db,
      `SELECT (SELECT content_version FROM user WHERE id = ?) AS user_version,
         (SELECT version FROM catalog_version WHERE id = 1) AS catalog_version`,
      userId,
    );
    return {
      user: Number(row?.user_version ?? 0),
      catalog: Number(row?.catalog_version ?? 0),
    };
  }
}
