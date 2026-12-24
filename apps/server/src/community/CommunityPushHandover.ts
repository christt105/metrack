import type { PushDeviceTarget } from '../push/PushDeviceTarget.js';
import type { ClaimedCommunityNews } from './ClaimedCommunityNews.js';

/** A notification the connector has to send now, once, and whether to ask for another one. */
export interface CommunityPushHandover {
  notification: (ClaimedCommunityNews & { devices: PushDeviceTarget[] }) | null;
  more: boolean;
}
