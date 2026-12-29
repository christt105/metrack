import type { AccountDeletionService } from '../account/AccountDeletionService.js';
import type { EditServices } from '../api/EditServices.js';
import type { Config } from '../config/Config.js';
import type { FetchFn } from '../http/FetchFn.js';
import type { ImageStore } from '../images/ImageStore.js';
import type { MetadataCache } from '../metadata/MetadataCache.js';
import type { PushNotifier } from '../push/PushNotifier.js';
import type { Logger } from '../notify/Logger.js';
import type { Repositories } from '../storage/repositories/Repositories.js';
import type { ImportServices } from '../import/ImportServices.js';
import type { SteamServices } from '../steam/SteamServices.js';
import type { UserScope } from '../users/UserScope.js';
import type { ConnectorMaintenance } from '../sync/ConnectorMaintenance.js';
import type { PendingReviewNotifier } from '../review-alerts/PendingReviewNotifier.js';
import type { ReviewReminders } from '../review-alerts/ReviewReminders.js';
import type { ScheduledTick } from './ScheduledTick.js';

/** What the Worker's `fetch` and `scheduled` handlers are built from, created once per isolate. */
export interface WorkerServices {
  config: Config;
  logger: Logger;
  fetchFn: FetchFn;
  scope: UserScope;
  repositories: Repositories;
  imageStore: ImageStore;
  metadataCache: MetadataCache;
  edit: EditServices;
  steam: SteamServices;
  /** Absent without a TMDB key. */
  imports?: ImportServices;
  accountDeletion: AccountDeletionService;
  /** Sends to one user's devices. */
  pushNotifierFor: (userId: number) => PushNotifier;
  /** Tells users about titles left pending review. */
  reviewAlerts: PendingReviewNotifier;
  /** Keeps the review reminders of hand edits. */
  reviewReminders: ReviewReminders;
  /** The jobs the home connector drives through `/api/connector/maintenance`. */
  maintenance: ConnectorMaintenance;
  scheduled: ScheduledTick;
}
