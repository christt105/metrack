import type { WrappedCacheEntry } from './WrappedCacheEntry.js';

/**
 * Keeps computed summaries per user and key. A stored body is fresh only while it was computed at the user's current content version, by the build that is running, and not too long ago, since shared catalog rows change without the version.
 */
export interface WrappedCache {
  lookup(userId: number, cacheKey: string): Promise<WrappedCacheEntry>;
  /** Keeps a body computed at `version`, replacing what was stored for the key by any build. */
  store(userId: number, cacheKey: string, version: number, body: string): Promise<void>;
}
