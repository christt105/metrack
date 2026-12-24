import { isCommunityQuietTime } from '../community/isCommunityQuietTime.js';
import type { Logger } from '../notify/Logger.js';
import type { CloudClient } from './CloudClient.js';
import { CloudError } from './CloudError.js';

/** The most notifications one tick asks the cloud to send. */
export const COMMUNITY_PUSH_MAX_CALLS = 20;

/**
 * Asks the cloud to send the community notifications that are due, one user per request, until none is left. A cloud
 * without the route (404) or that cannot send (501) is logged once and asked again on the next tick. It never rejects.
 */
export class CommunityPushLoop {
  private unavailable = false;

  constructor(
    private readonly cloud: CloudClient,
    private readonly logger: Logger,
    private readonly now: () => Date = () => new Date(),
    private readonly pauseMs: number = 1000,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  async tick(): Promise<void> {
    if (isCommunityQuietTime(this.now())) return;
    try {
      for (let calls = 0; calls < COMMUNITY_PUSH_MAX_CALLS; calls += 1) {
        if (calls > 0) await this.sleep(this.pauseMs);
        const { more } = await this.cloud.sendCommunityPush();
        this.unavailable = false;
        if (!more) return;
      }
    } catch (error) {
      const missing = error instanceof CloudError && [404, 501].includes(error.status);
      if (!(missing && this.unavailable)) {
        this.logger.error(
          `community notifications stopped: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      this.unavailable = missing;
    }
  }
}
