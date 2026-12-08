import type { Logger } from '../notify/Logger.js';
import type { ReviewReminderJob } from './ReviewReminderJob.js';

/** The most users one home run sends reminders to; the rest wait for the next run. */
export const HOME_REMINDER_USERS = 100;

/** Sends the due review reminders on the home server, once at start and then on a fixed tick. */
export class ReviewReminderScheduler {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly job: ReviewReminderJob,
    private readonly logger: Logger,
    private readonly now: () => Date = () => new Date(),
  ) {}

  start(tickMs = 15 * 60 * 1000): void {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), tickMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  /** Runs one pass unless one is still going and answers how many notifications it sent. */
  async tick(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      return await this.job.run(this.now(), HOME_REMINDER_USERS);
    } catch (error) {
      this.logger.error(
        `review reminders failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return 0;
    } finally {
      this.running = false;
    }
  }
}
