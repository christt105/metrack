import type { WrappedCache } from '../../wrapped/WrappedCache.js';
import type { WrappedCacheEntry } from '../../wrapped/WrappedCacheEntry.js';
import type { D1Database } from './D1Database.js';
import { RENDER_MAX_AGE_SECONDS } from './D1PublicRenderCache.js';
import { execute, queryFirst } from './d1Query.js';

/** Keeps computed summaries in the `public_render` table of D1 under `<key>@<build>`, next to the public pages; rows of other builds are removed when a key is stored again. */
export class D1WrappedCache implements WrappedCache {
  constructor(
    private readonly db: D1Database,
    private readonly build: string,
    private readonly now: () => Date = () => new Date(),
    private readonly maxAgeSeconds = RENDER_MAX_AGE_SECONDS,
  ) {}

  async lookup(userId: number, cacheKey: string): Promise<WrappedCacheEntry> {
    const row = await queryFirst(
      this.db,
      `SELECT u.content_version, r.version AS render_version, r.rendered_at, r.body
         FROM user u
         LEFT JOIN public_render r ON r.user_id = u.id AND r.cache_key = ?
         WHERE u.id = ?`,
      `${cacheKey}@${this.build}`,
      userId,
    );
    const version = Number(row?.content_version ?? 0);
    const fresh =
      row !== undefined &&
      row.render_version !== null &&
      Number(row.render_version) === version &&
      this.seconds() - Number(row.rendered_at) < this.maxAgeSeconds;
    return { version, body: fresh ? String(row.body) : null };
  }

  async store(userId: number, cacheKey: string, version: number, body: string): Promise<void> {
    const prefix = `${cacheKey}@`;
    const key = `${prefix}${this.build}`;
    await execute(
      this.db,
      'INSERT OR REPLACE INTO public_render (user_id, cache_key, version, rendered_at, content_type, body) VALUES (?, ?, ?, ?, ?, ?)',
      userId,
      key,
      version,
      this.seconds(),
      'application/json; charset=utf-8',
      body,
    );
    await execute(
      this.db,
      'DELETE FROM public_render WHERE user_id = ? AND substr(cache_key, 1, ?) = ? AND cache_key <> ?',
      userId,
      prefix.length,
      prefix,
      key,
    );
  }

  private seconds(): number {
    return Math.floor(this.now().getTime() / 1000);
  }
}
