import { buildCommunityPush } from '../community/buildCommunityPush.js';
import type { CommunityPushHandover } from '../community/CommunityPushHandover.js';
import type { CommunityPushOutcomes } from '../community/CommunityPushOutcomes.js';
import { isCommunityQuietTime } from '../community/isCommunityQuietTime.js';
import type { Logger } from '../notify/Logger.js';
import { buildPushMessage } from '../push/buildPushMessage.js';
import type { WebPushSender } from '../push/WebPushSender.js';
import type { CloudClient } from './CloudClient.js';
import { CloudError } from './CloudError.js';

/** The most notifications one tick asks the cloud for. */
export const COMMUNITY_PUSH_MAX_CLAIMS = 20;

/** The cloud has no such route, has other VAPID keys, or has none. */
const UNAVAILABLE: readonly number[] = [404, 409, 501];

/**
 * Sends the community notifications: asks the cloud for one at a time, writes it, encrypts it and posts it to the push
 * service of each device, until none is left. The cloud marks each one as told when it hands it over, so nothing is
 * asked for without keys to sign with, and one that fails is not tried again. Each request also reports what the push
 * services said about the notification before it, so there is always one more after sending. The subscriptions live
 * only in memory. A cloud that cannot hand anything over is logged once and asked again on the next tick. It never
 * rejects.
 */
export class CommunityPushLoop {
  private unavailable = false;

  constructor(
    private readonly cloud: Pick<CloudClient, 'communityPush'>,
    private readonly sender: Pick<WebPushSender, 'publicKey' | 'canSign' | 'send'>,
    private readonly logger: Logger,
    private readonly now: () => Date = () => new Date(),
    private readonly pauseMs: number = 1000,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  async tick(): Promise<void> {
    if (isCommunityQuietTime(this.now())) return;
    if (!(await this.sender.canSign())) {
      this.reportUnavailable('the VAPID keys are not a pair');
      return;
    }
    try {
      let outcomes: CommunityPushOutcomes | undefined;
      for (let calls = 0; ; calls += 1) {
        if (calls > 0) await this.sleep(this.pauseMs);
        const claim = calls < COMMUNITY_PUSH_MAX_CLAIMS && !isCommunityQuietTime(this.now());
        if (!claim && !outcomes) return;
        const { notification, more } = await this.cloud.communityPush({
          claim,
          vapidPublicKey: this.sender.publicKey,
          ...(outcomes ? { outcomes } : {}),
        });
        this.unavailable = false;
        if (!notification && !more) return;
        outcomes = notification ? await this.send(notification) : undefined;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (error instanceof CloudError && UNAVAILABLE.includes(error.status)) {
        this.reportUnavailable(message);
      } else {
        this.unavailable = false;
        this.logger.error(`community notifications stopped: ${message}`);
      }
    }
  }

  private async send({
    userId,
    news,
    devices,
  }: NonNullable<CommunityPushHandover['notification']>): Promise<CommunityPushOutcomes> {
    const { title, body, options } = buildCommunityPush(news);
    const message = buildPushMessage(title, body, options);
    const outcomes = await Promise.all(
      devices.map(async (device) => ({
        id: device.id,
        outcome: await this.sender.send(device, message),
      })),
    );
    return {
      userId,
      devices: outcomes.flatMap(({ id, outcome }) =>
        outcome === 'failed' ? [] : [{ id, outcome }],
      ),
    };
  }

  private reportUnavailable(reason: string): void {
    if (!this.unavailable) this.logger.error(`community notifications stopped: ${reason}`);
    this.unavailable = true;
  }
}
