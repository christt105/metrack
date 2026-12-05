import type { PushTarget } from './PushTarget.js';

/** One of the owner's push subscriptions, as the connector caches it to send operator alerts itself. */
export interface OperatorDevice extends PushTarget {
  id: number;
}
