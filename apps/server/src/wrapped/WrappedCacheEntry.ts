/** What the cache holds for one key of a user: the user's content version now, and the stored body when it is still fresh. */
export interface WrappedCacheEntry {
  version: number;
  body: string | null;
}
