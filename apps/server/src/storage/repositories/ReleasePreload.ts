import type { AlertKey, Season } from '@metrack/domain';

/** What a batch of release checks reads about the series it is about to look at, read once for all of them. */
export interface ReleasePreload {
  /** The episode groups some user follows each series by, as stored: empty for the regular seasons. */
  groups: ReadonlyMap<number, readonly string[]>;
  /** The seasons of the user in scope of every ordering, by series id, ordered by number. */
  seasons: ReadonlyMap<number, readonly Season[]>;
  /** The alert keys already recorded for the user's seasons of those series, by season id. */
  alertKeys: ReadonlyMap<number, readonly AlertKey[]>;
}
