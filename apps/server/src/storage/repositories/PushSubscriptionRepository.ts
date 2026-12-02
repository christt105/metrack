import type { NewPushSubscription } from './NewPushSubscription.js';
import type { StoredPushSubscription } from './StoredPushSubscription.js';

/** The devices that receive Web Push notifications. Every method but `userIds` acts on the user in scope. */
export interface PushSubscriptionRepository {
  /**
   * Stores the subscription for the user in scope. A subscription with the same endpoint is updated in place and
   * moved to this user, keeping its creation date and last success.
   */
  save(subscription: NewPushSubscription): Promise<void>;
  /** The user's subscriptions, oldest first. */
  list(): Promise<StoredPushSubscription[]>;
  /** Removes one of the user's subscriptions. Resolves to false when they have none with that id. */
  delete(id: number): Promise<boolean>;
  /** Removes the user's subscription with that endpoint. Resolves to false when they have none. */
  deleteByEndpoint(endpoint: string): Promise<boolean>;
  markSuccess(id: number, at: string): Promise<void>;
  /** Every user with at least one subscription, ordered by id, whoever is in scope. */
  userIds(): Promise<number[]>;
}
