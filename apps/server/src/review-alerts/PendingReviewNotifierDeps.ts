import type { Logger } from '../notify/Logger.js';
import type { Notifier } from '../notify/Notifier.js';
import type { UserSettingsRepository } from '../storage/repositories/UserSettingsRepository.js';
import type { UserScope } from '../users/UserScope.js';
import type { ReviewTitleSources } from './ReviewTitleSources.js';

export interface PendingReviewNotifierDeps {
  settings: UserSettingsRepository;
  titles: ReviewTitleSources;
  scope: UserScope;
  /** Sends to one user's devices. */
  notifierFor: (userId: number) => Notifier;
  logger: Logger;
}
