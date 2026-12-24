import { ApiError } from '../api/ApiError.js';
import { toPushDeviceTarget } from '../push/toPushDeviceTarget.js';
import type { PushSubscriptionRepository } from '../storage/repositories/PushSubscriptionRepository.js';
import type { UserScope } from '../users/UserScope.js';
import type { CommunityNewsClaimer } from './CommunityNewsClaimer.js';
import type { CommunityPushHandover } from './CommunityPushHandover.js';
import type { CommunityPushOutcomes } from './CommunityPushOutcomes.js';
import type { CommunityPushRequest } from './CommunityPushRequest.js';

/**
 * Hands the community notifications to the home connector, which writes, encrypts and sends them: each one with the
 * devices of its user, and already marked as told. It also records what the push services said about the previous one.
 */
export class CommunityPushDesk {
  constructor(
    private readonly claimer: CommunityNewsClaimer,
    private readonly subscriptions: PushSubscriptionRepository,
    private readonly scope: UserScope,
    private readonly vapidPublicKey: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async handOver(request: CommunityPushRequest): Promise<CommunityPushHandover> {
    if (request.outcomes) await this.record(request.outcomes);
    if (!request.claim) return { notification: null, more: false };
    if (request.vapidPublicKey !== this.vapidPublicKey) {
      throw ApiError.conflict(
        'vapid_key_mismatch',
        'The connector has other VAPID keys, which the devices would refuse',
      );
    }
    const { claimed, more } = await this.claimer.claim(this.now());
    if (!claimed) return { notification: null, more };
    const devices = await this.scope.run(claimed.userId, () => this.subscriptions.list());
    return { notification: { ...claimed, devices: devices.map(toPushDeviceTarget) }, more };
  }

  private record({ userId, devices }: CommunityPushOutcomes): Promise<void> {
    const at = this.now().toISOString();
    return this.scope.run(userId, async () => {
      for (const { id, outcome } of devices) {
        if (outcome === 'gone') await this.subscriptions.delete(id);
        else await this.subscriptions.markSuccess(id, at);
      }
    });
  }
}
