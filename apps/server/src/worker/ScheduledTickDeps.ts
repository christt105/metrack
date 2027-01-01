import type { ActivityRepository } from '../storage/repositories/ActivityRepository.js';
import type { CommunityPushJob } from '../community/CommunityPushJob.js';
import type { ConnectorSilenceWatch } from '../alerts/ConnectorSilenceWatch.js';
import type { AccountDeletionService } from '../account/AccountDeletionService.js';
import type { GameArtworkBackfill } from '../backfill/GameArtworkBackfill.js';
import type { TitleDetailsBackfill } from '../backfill/TitleDetailsBackfill.js';
import type { SteamAchievementsBacklog } from '../steam/SteamAchievementsBacklog.js';
import type { SteamLibraryRefresh } from '../steam/SteamLibraryRefresh.js';
import type { SeasonCatalogBackfill } from '../seasons/SeasonCatalogBackfill.js';
import type { SeasonCatalogRefresh } from '../seasons/SeasonCatalogRefresh.js';
import type { SeasonCacheJob } from '../seasons/SeasonCacheJob.js';
import type { UnusedOrderingsCleanup } from '../seasons/UnusedOrderingsCleanup.js';
import type { Logger } from '../notify/Logger.js';
import type { ReviewReminderJob } from '../review-alerts/ReviewReminderJob.js';

export interface ScheduledTickDeps {
  accounts: AccountDeletionService;
  community?: ActivityRepository;
  connectorWatch?: ConnectorSilenceWatch;
  reviewReminders?: ReviewReminderJob;
  /** The fallback for the home connector, which normally sends these. */
  communityPush?: CommunityPushJob;
  titleDetails?: TitleDetailsBackfill;
  artwork?: GameArtworkBackfill;
  steamRefresh?: SteamLibraryRefresh;
  steamBacklog?: SteamAchievementsBacklog;
  seasonCatalogs?: SeasonCatalogBackfill;
  catalogRefresh?: SeasonCatalogRefresh;
  seasonCache?: SeasonCacheJob;
  orderingCleanup?: UnusedOrderingsCleanup;
  logger: Logger;
}
