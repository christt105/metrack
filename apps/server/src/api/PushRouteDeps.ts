import type { PushNotifier } from '../push/PushNotifier.js';
import type { VapidConfig } from '../push/VapidConfig.js';
import type { PushSubscriptionRepository } from '../storage/repositories/PushSubscriptionRepository.js';

export interface PushRouteDeps {
  subscriptions: PushSubscriptionRepository;
  /** The VAPID identity; without it the routes say push is off. */
  vapid: VapidConfig | undefined;
  /** The notifier that sends to one user's devices. */
  notifierFor: (userId: number) => PushNotifier;
  now?: () => Date;
}
