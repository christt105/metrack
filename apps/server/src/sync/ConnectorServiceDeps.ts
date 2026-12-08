import type { MetadataCache } from '../metadata/MetadataCache.js';
import type { MediaEditor } from '../media/MediaEditor.js';
import type { ContentVersions } from '../site/ContentVersions.js';
import type { MetadataStateRepository } from '../storage/repositories/MetadataStateRepository.js';
import type { Notifier } from '../notify/Notifier.js';
import type { PushSubscriptionRepository } from '../storage/repositories/PushSubscriptionRepository.js';
import type { MovieDateRepository } from '../storage/repositories/MovieDateRepository.js';
import type { ReleaseDateAlertRepository } from '../storage/repositories/ReleaseDateAlertRepository.js';
import type { ReleaseAlertRepository } from '../storage/repositories/ReleaseAlertRepository.js';
import type { UserRepository } from '../storage/repositories/UserRepository.js';
import type { UserSettingsRepository } from '../storage/repositories/UserSettingsRepository.js';
import type { UserScope } from '../users/UserScope.js';
import type { PendingReviewNotifier } from '../review-alerts/PendingReviewNotifier.js';
import type { ConnectorMaintenance } from './ConnectorMaintenance.js';
import type { SyncApplier } from './SyncApplier.js';
import type { SyncTargets } from './SyncTargets.js';

export interface ConnectorServiceDeps {
  users: UserRepository;
  settings: UserSettingsRepository;
  targets: SyncTargets;
  applier: SyncApplier;
  versions: ContentVersions;
  alerts: ReleaseAlertRepository;
  movieDates: MovieDateRepository;
  dateAlerts: ReleaseDateAlertRepository;
  /** Tells which users have devices that receive alerts. */
  subscriptions: PushSubscriptionRepository;
  /** Sends to one user's devices. */
  notifierFor: (userId: number) => Notifier;
  scope: UserScope;
  /** Lists the titles never fetched, for the types `metadata` supports. */
  states: MetadataStateRepository;
  /** Fetches the metadata of created titles; refreshing answers 501 without it. */
  metadata?: MetadataCache;
  editor?: MediaEditor;
  /** The jobs the connector may drive; a missing one answers 501. */
  maintenance?: ConnectorMaintenance;
  /** Tells users about the titles a sync left pending review; without it nothing is sent. */
  reviewAlerts?: PendingReviewNotifier;
}
