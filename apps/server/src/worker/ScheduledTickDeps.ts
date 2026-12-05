import type { ConnectorSilenceWatch } from '../alerts/ConnectorSilenceWatch.js';
import type { AccountDeletionService } from '../account/AccountDeletionService.js';
import type { GameArtworkBackfill } from '../backfill/GameArtworkBackfill.js';
import type { MovieRuntimeBackfill } from '../backfill/MovieRuntimeBackfill.js';
import type { SeasonCacheJob } from '../seasons/SeasonCacheJob.js';
import type { UnusedOrderingsCleanup } from '../seasons/UnusedOrderingsCleanup.js';
import type { Logger } from '../notify/Logger.js';

export interface ScheduledTickDeps {
  accounts: AccountDeletionService;
  connectorWatch?: ConnectorSilenceWatch;
  runtimes?: MovieRuntimeBackfill;
  artwork?: GameArtworkBackfill;
  seasonCache?: SeasonCacheJob;
  orderingCleanup?: UnusedOrderingsCleanup;
  logger: Logger;
}
