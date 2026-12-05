import type { Logger } from '../notify/Logger.js';
import type { Notifier } from '../notify/Notifier.js';
import type { Scheduler } from '../jobs/Scheduler.js';
import { CloudClient } from './CloudClient.js';
import { ConnectorQueue } from './ConnectorQueue.js';
import { ConnectorStateStore } from './ConnectorStateStore.js';
import { FailureAlert } from './FailureAlert.js';
import { retryDelay } from './retryDelay.js';

/**
 * Asks the cloud who has a Jellyfin account and queues a sync for each of them, now and then every `intervalMs`, in
 * case a webhook was lost. When the cloud cannot be reached it tries again after 1, 5, 15 and then every 60 minutes,
 * and reports a run of failures once. Each pass that reaches the cloud also calls `onReachable`, which must not throw.
 */
export class FullPass {
  private failures = 0;
  private lastWebhookAt: number | undefined;
  private readonly alert: FailureAlert;

  constructor(
    private readonly cloud: CloudClient,
    private readonly queue: ConnectorQueue,
    private readonly store: ConnectorStateStore,
    notifier: Notifier,
    private readonly logger: Logger,
    private readonly scheduler: Scheduler,
    private readonly intervalMs: number,
    private readonly burstGapMs: number = 0,
    private readonly now: () => number = Date.now,
    private readonly onReachable?: () => Promise<void>,
  ) {
    this.alert = new FailureAlert(notifier, 'the pass over every user');
  }

  /** The users seen by the last pass. */
  knownUsers(): number[] {
    return this.store.read().users;
  }

  /** Reads who has a Jellyfin account and queues a sync for each. Fails when the cloud cannot be reached. */
  async queueUsers(): Promise<number[]> {
    const ids = await this.readUsers();
    this.logger.info(`Full pass queued ${ids.length} users`);
    return ids;
  }

  /**
   * Queues a sync for every user after a webhook. The first notice of a burst, one that comes more than `burstGapMs`
   * after the previous one, re-reads the users from the cloud so a newly linked account is queued right away; the
   * rest of the burst queues the users already known. When the cloud cannot be reached it queues the users of the
   * last read instead, and only fails when there are none.
   */
  async queueUsersForWebhook(): Promise<number> {
    const now = this.now();
    const inBurst = this.lastWebhookAt !== undefined && now - this.lastWebhookAt < this.burstGapMs;
    this.lastWebhookAt = now;
    const known = this.knownUsers();
    if (inBurst && known.length > 0) {
      this.queue.markAll(known);
      return known.length;
    }
    try {
      const ids = await this.readUsers();
      this.logger.info(`Webhook burst queued ${ids.length} users`);
      return ids.length;
    } catch (error) {
      if (known.length === 0) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Webhook could not read the users, queueing the ${known.length} known ones: ${reason}`,
      );
      this.queue.markAll(known);
      return known.length;
    }
  }

  private async readUsers(): Promise<number[]> {
    const ids = (await this.cloud.users()).map((user) => user.id);
    this.store.write({ ...this.store.read(), users: ids });
    this.queue.markAll(ids);
    return ids;
  }

  /** Queues every user, then schedules the next pass: after the interval, or sooner when this one failed. */
  async run(): Promise<void> {
    let delay = this.intervalMs;
    try {
      await this.queueUsers();
      await this.onReachable?.();
      this.failures = 0;
      await this.alert.recovered();
    } catch (error) {
      this.failures += 1;
      delay = retryDelay(this.failures);
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`Full pass failed (attempt ${this.failures}): ${reason}`);
      await this.alert.failed(this.failures, reason);
    }
    this.scheduler.schedule(() => void this.run(), delay);
  }
}
