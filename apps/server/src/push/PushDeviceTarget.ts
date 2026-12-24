import type { StoredPushSubscription } from '../storage/repositories/StoredPushSubscription.js';

/** A push subscription as the cloud hands it to the connector, which sends to it by itself. */
export type PushDeviceTarget = Pick<StoredPushSubscription, 'id' | 'endpoint' | 'p256dh' | 'auth'>;
