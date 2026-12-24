import type { PushOutcome } from '../push/PushOutcome.js';

/** What the push services said about the devices of one user, without the ones that failed. */
export interface CommunityPushOutcomes {
  userId: number;
  devices: { id: number; outcome: Exclude<PushOutcome, 'failed'> }[];
}
