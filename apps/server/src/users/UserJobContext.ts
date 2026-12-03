import { LogNotifier } from '../notify/LogNotifier.js';
import type { Logger } from '../notify/Logger.js';
import type { Notifier } from '../notify/Notifier.js';
import { PushNotifier } from '../push/PushNotifier.js';
import type { WebPushSender } from '../push/WebPushSender.js';
import type { Scheduler } from '../jobs/Scheduler.js';
import type { PushSubscriptionRepository } from '../storage/repositories/PushSubscriptionRepository.js';
import type { UserSettingsRepository } from '../storage/repositories/UserSettingsRepository.js';
import { ScopedScheduler } from './ScopedScheduler.js';
import type { UserScope } from './UserScope.js';
import type { UserSettings } from '@metrack/domain';

export interface UserJobContextDeps {
  timer: Scheduler;
  scope: UserScope;
  settings: UserSettingsRepository;
  subscriptions: PushSubscriptionRepository;
  /** Sends the notifications; without it they are only logged. */
  push: WebPushSender | undefined;
  logger: Logger;
}

/** What every per-user job gets: its user's settings, a scheduler that runs as that user, their alerts and a labelled log. */
export class UserJobContext {
  constructor(private readonly deps: UserJobContextDeps) {}

  get settings(): UserSettingsRepository {
    return this.deps.settings;
  }

  get scope(): UserScope {
    return this.deps.scope;
  }

  /** Whether alerts can reach anyone: without Web Push configured they are only logged. */
  get canNotify(): boolean {
    return this.deps.push !== undefined;
  }

  scheduler(userId: number): Scheduler {
    return new ScopedScheduler(this.deps.timer, this.deps.scope, userId);
  }

  /** Sends to the user's subscribed devices, and only logs the alert when they have none. */
  notifier(userId: number): Notifier {
    const logger = this.logger(userId);
    return new PushNotifier(
      userId,
      this.deps.subscriptions,
      this.deps.scope,
      this.deps.push,
      logger,
      new LogNotifier(logger),
    );
  }

  logger(userId: number): Logger {
    const prefix = `[user ${userId}] `;
    return {
      info: (message) => this.deps.logger.info(`${prefix}${message}`),
      error: (message) => this.deps.logger.error(`${prefix}${message}`),
    };
  }

  /** The users with at least one subscribed device, ordered by id. */
  usersWithDevices(): Promise<number[]> {
    return this.deps.subscriptions.userIds();
  }

  /** The users whose settings enable a job, ordered by id. */
  async usersWith(enabled: (settings: UserSettings) => unknown): Promise<number[]> {
    return (await this.deps.settings.list())
      .filter((entry) => Boolean(enabled(entry.settings)))
      .map((entry) => entry.userId);
  }
}
