import type { ActivityCollection, TitleFriend } from '@metrack/domain';
import {
  currentSeriesFromRow,
  friendEntryFromRow,
  friendSeriesFromRow,
  seasonCatalogFromRow,
  seasonWatchesFromRow,
  viewedSeasonFromRow,
} from './mapping/friendProgressRows.js';
import {
  CURRENT_SERIES_SQL,
  friendEntriesSql,
  friendSeriesSql,
  SEASON_CATALOGS_SQL,
  SEASON_WATCHES_SQL,
  VIEWED_SEASONS_SQL,
} from './mapping/friendProgressSql.js';
import type { Row } from './mapping/Row.js';
import type { SqlValue } from './mapping/SqlValue.js';
import type { CurrentSeries } from './repositories/CurrentSeries.js';
import type { FriendProgressRepository } from './repositories/FriendProgressRepository.js';
import type { FriendSeries } from './repositories/FriendSeries.js';
import type { SeasonCatalog } from './repositories/SeasonCatalog.js';
import type { SeasonWatches } from './repositories/SeasonWatches.js';
import type { ViewedSeason } from './repositories/ViewedSeason.js';
import type { ViewedSeasonRequest } from './repositories/ViewedSeasonRequest.js';
import type { WatchRequest } from './repositories/WatchRequest.js';

export abstract class SqlFriendProgressRepository implements FriendProgressRepository {
  protected abstract read(sql: string, ...params: SqlValue[]): Promise<Row[]>;

  async entries(
    viewer: number,
    collection: Exclude<ActivityCollection, 'series' | 'season'>,
    itemId: number,
  ): Promise<TitleFriend[]> {
    const rows = await this.read(friendEntriesSql(collection), viewer, itemId, itemId);
    return rows.map(friendEntryFromRow);
  }

  async series(
    viewer: number,
    collection: 'series' | 'season',
    itemId: number,
  ): Promise<FriendSeries[]> {
    const rows = await this.read(friendSeriesSql(collection), viewer, itemId, itemId);
    return rows.map(friendSeriesFromRow);
  }

  async current(userId: number): Promise<CurrentSeries[]> {
    return (await this.read(CURRENT_SERIES_SQL, userId)).map(currentSeriesFromRow);
  }

  async catalogs(seasonIds: readonly number[]): Promise<SeasonCatalog[]> {
    const rows = await this.read(SEASON_CATALOGS_SQL, JSON.stringify(seasonIds));
    return rows.map(seasonCatalogFromRow);
  }

  async watches(
    requests: readonly WatchRequest[],
    keys: Readonly<Record<number, readonly string[]>>,
  ): Promise<SeasonWatches[]> {
    const rows = await this.read(
      SEASON_WATCHES_SQL,
      JSON.stringify(keys),
      JSON.stringify(
        requests.map(({ userId, seriesId, seasonId, dated }) => [
          userId,
          seriesId,
          seasonId,
          dated ? 1 : 0,
        ]),
      ),
    );
    return rows.map(seasonWatchesFromRow);
  }

  async viewed(requests: readonly ViewedSeasonRequest[]): Promise<ViewedSeason[]> {
    const rows = await this.read(
      VIEWED_SEASONS_SQL,
      JSON.stringify(
        requests.map((request) => [
          request.userId,
          request.seriesId,
          request.seasonId,
          request.seasonNumber,
          request.listed ? 1 : 0,
          request.dated ? 1 : 0,
          request.wholeSeries ? 1 : 0,
        ]),
      ),
    );
    return rows.map(viewedSeasonFromRow);
  }
}
