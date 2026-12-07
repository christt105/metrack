import type { CatalogVersionSource } from './CatalogVersionSource.js';
import type { ContentVersions } from './ContentVersions.js';
import type { LibraryVersion } from './LibraryVersion.js';

/**
 * Counters kept in memory, for the home server, whose database has no content version column; the catalog version
 * is read from the database. The counters restart at 0, but the library version starts from a base that differs on
 * every start, so a validator issued before a restart never matches after it.
 */
export class MemoryContentVersions implements ContentVersions {
  private readonly versions = new Map<number, number>();

  constructor(
    private readonly catalog: CatalogVersionSource,
    private readonly base: number = Math.floor(Math.random() * 2 ** 40),
  ) {}

  async bump(userId: number): Promise<void> {
    this.versions.set(userId, (this.versions.get(userId) ?? 0) + 1);
  }

  async current(userId: number): Promise<number> {
    return this.versions.get(userId) ?? 0;
  }

  async library(userId: number): Promise<LibraryVersion> {
    return {
      user: this.base + (await this.current(userId)),
      catalog: await this.catalog.current(),
    };
  }
}
