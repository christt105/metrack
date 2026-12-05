import { LogNotifier } from '../notify/LogNotifier.js';
import type { Logger } from '../notify/Logger.js';
import type { PushSubscriptionRepository } from '../storage/repositories/PushSubscriptionRepository.js';
import { OWNER_ID } from '../users/OWNER_ID.js';
import type { UserScope } from '../users/UserScope.js';
import { PushNotifier } from './PushNotifier.js';
import type { WebPushSender } from './WebPushSender.js';

/** Sends the operator's alerts to the owner's devices, and only logs them without a sender or a device. */
export function createOwnerPushNotifier(
  subscriptions: PushSubscriptionRepository,
  scope: UserScope,
  sender: WebPushSender | undefined,
  logger: Logger,
): PushNotifier {
  return new PushNotifier(OWNER_ID, subscriptions, scope, sender, logger, new LogNotifier(logger));
}
