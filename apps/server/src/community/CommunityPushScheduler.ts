import type { Logger } from '../notify/Logger.js';
import type { CommunityPushJob } from './CommunityPushJob.js';

/** The most notifications one home run sends; the rest wait for the next run. */
export const HOME_COMMUNITY_PUSHES = 100;

/** Sends the community notifications on the home server, once at start and then on a fixed tick. */
export class CommunityPushScheduler {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly job: CommunityPushJob,
    private readonly logger: Logger,
    private readonly now: () => Date = () => new Date(),
  ) {}

  start(tickMs = 10 * 60 * 1000): void {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), tickMs);
    this.timer.unref();
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  /** Runs one pass unless one is still going and answers how many notifications it sent. */
  async tick(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      return (await this.job.run(this.now(), HOME_COMMUNITY_PUSHES)).processed;
    } catch (error) {
      this.logger.error(
        `community notifications failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return 0;
    } finally {
      this.running = false;
    }
  }
}
