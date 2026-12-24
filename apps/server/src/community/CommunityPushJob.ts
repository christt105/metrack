import type { PushNotifier } from '../push/PushNotifier.js';
import type { CatchUpBatch } from '../sync/CatchUpBatch.js';
import { buildCommunityPush } from './buildCommunityPush.js';
import type { CommunityNewsClaimer } from './CommunityNewsClaimer.js';

/**
 * Sends the community notifications from the process that has the data: the home server, and the Worker while the home
 * connector is silent. Each one is claimed before it is sent, so one that fails is lost and never sent twice.
 */
export class CommunityPushJob {
  constructor(
    private readonly claimer: CommunityNewsClaimer,
    private readonly notifierFor: (userId: number) => Pick<PushNotifier, 'deliver'>,
  ) {}

  /** Sends at most `maxRecipients` notifications; `more` says that it stopped there, so others may be waiting. */
  async run(now: Date, maxRecipients: number): Promise<CatchUpBatch> {
    let processed = 0;
    for (let turn = 0; turn < maxRecipients; turn += 1) {
      const { claimed, more } = await this.claimer.claim(now);
      if (claimed) {
        const { title, body, options } = buildCommunityPush(claimed.news);
        await this.notifierFor(claimed.userId).deliver(title, body, options);
        processed += 1;
      }
      if (!more) return { processed, more: false };
    }
    return { processed, more: true };
  }
}
