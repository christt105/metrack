import type { ActivityCollection, TitleFriend } from '@metrack/domain';
import type { CurrentSeries } from './CurrentSeries.js';
import type { FriendSeries } from './FriendSeries.js';
import type { SeasonCatalog } from './SeasonCatalog.js';
import type { SeasonWatches } from './SeasonWatches.js';
import type { ViewedSeason } from './ViewedSeason.js';
import type { ViewedSeasonRequest } from './ViewedSeasonRequest.js';
import type { WatchRequest } from './WatchRequest.js';

/**
 * What the people someone follows have of a title. Not scoped. People and series are only listed while others may
 * see them; catalogs and watches are then read for the ones listed.
 */
export interface FriendProgressRepository {
  /** The followed people whose public page shows a movie, game or book, by name. */
  entries(
    viewer: number,
    collection: Exclude<ActivityCollection, 'series' | 'season'>,
    itemId: number,
  ): Promise<TitleFriend[]>;
  /** The followed people whose public page shows a series, or the season of one, by name. */
  series(viewer: number, collection: 'series' | 'season', itemId: number): Promise<FriendSeries[]>;
  /** The series a visible person is in the middle of, in no order. */
  current(userId: number): Promise<CurrentSeries[]>;
  catalogs(seasonIds: readonly number[]): Promise<SeasonCatalog[]>;
  /** One answer per request; `keys` holds the episode keys of each requested season. */
  watches(
    requests: readonly WatchRequest[],
    keys: Readonly<Record<number, readonly string[]>>,
  ): Promise<SeasonWatches[]>;
  /** The catalog of each season together with one person's viewings of it, one answer per request. */
  viewed(requests: readonly ViewedSeasonRequest[]): Promise<ViewedSeason[]>;
}
