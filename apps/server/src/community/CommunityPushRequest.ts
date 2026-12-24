import type { CommunityPushOutcomes } from './CommunityPushOutcomes.js';

/** One call of the connector: it asks for the next notification, reports the previous one, or both. */
export interface CommunityPushRequest {
  claim: boolean;
  /** The key the connector signs with. Subscriptions only accept the one they were made with. */
  vapidPublicKey: string;
  outcomes?: CommunityPushOutcomes;
}
