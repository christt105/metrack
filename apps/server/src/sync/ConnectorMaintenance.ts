import type { CommunityBackfillBatch } from '../community/CommunityBackfillBatch.js';
import type { CommunityBackfillLimits } from '../community/CommunityBackfillLimits.js';
import type { CommunityBackfillRequest } from '../community/CommunityBackfillRequest.js';
import type { CommunityPushHandover } from '../community/CommunityPushHandover.js';
import type { CommunityPushRequest } from '../community/CommunityPushRequest.js';
import type { CatalogRefreshLimits } from '../seasons/CatalogRefreshLimits.js';
import type { CatchUpBatch } from './CatchUpBatch.js';

/** The background jobs the home connector may drive batch by batch; each is absent when the server lacks its provider key. */
export interface ConnectorMaintenance {
  /** Fetches the episode catalogs of a few tracked seasons that have none. */
  seasonCatalogs?: { runCatchUp(limit: number): Promise<CatchUpBatch> };
  /** Checks a few series against TMDB and fetches again the stored season catalogs that changed. */
  catalogRefresh?: { runCatchUp(limits: CatalogRefreshLimits): Promise<CatchUpBatch> };
  /** Refreshes the Steam library of one user, a capped number of writes at a time. */
  steamLibrary?: { runCatchUp(): Promise<CatchUpBatch> };
  /** Checks the Steam achievements of a few games. */
  steamAchievements?: { runCatchUp(limit: number): Promise<CatchUpBatch> };
  /** Hands over the community notifications that are due, for the connector to send. */
  communityPush?: { handOver(request: CommunityPushRequest): Promise<CommunityPushHandover> };
  /** Creates the recent community activity that was never recorded. Only runs when asked for by hand. */
  communityActivity?: {
    runCatchUp(
      request: CommunityBackfillRequest,
      limits: CommunityBackfillLimits,
    ): Promise<CommunityBackfillBatch>;
  };
}
