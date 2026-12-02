import type { Logger } from '../notify/Logger.js';
import type { Notifier } from '../notify/Notifier.js';
import type { NotifyOptions } from '../notify/NotifyOptions.js';
import type { PushSubscriptionRepository } from '../storage/repositories/PushSubscriptionRepository.js';
import type { UserScope } from '../users/UserScope.js';
import { buildPushMessage } from './buildPushMessage.js';
import type { WebPushSender } from './WebPushSender.js';

/**
 * Sends one user's notifications to every device they subscribed, one request each. It reports delivery when at
 * least one push service accepted the message, and forgets the devices whose subscription the service says is gone.
 * Without a sender or a device it hands the notification to `fallback`, or reports it as not delivered.
 */
export class PushNotifier implements Notifier {
  constructor(
    private readonly userId: number,
    private readonly subscriptions: PushSubscriptionRepository,
    private readonly scope: UserScope,
    private readonly sender: WebPushSender | undefined,
    private readonly logger: Logger,
    private readonly fallback?: Notifier,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async notify(title: string, message: string, options?: NotifyOptions): Promise<boolean> {
    const result = await this.deliver(title, message, options);
    if (result.devices === 0 && this.fallback) return this.fallback.notify(title, message, options);
    return result.delivered > 0;
  }

  /** Sends to every device and counts them and the ones that accepted. */
  async deliver(
    title: string,
    message: string,
    options?: NotifyOptions,
  ): Promise<{ devices: number; delivered: number }> {
    const sender = this.sender;
    if (!sender) return { devices: 0, delivered: 0 };
    try {
      return await this.scope.run(this.userId, async () => {
        const devices = await this.subscriptions.list();
        if (devices.length === 0) return { devices: 0, delivered: 0 };
        const body = buildPushMessage(title, message, options);
        const outcomes = await Promise.all(devices.map((device) => sender.send(device, body)));
        const at = this.now().toISOString();
        let delivered = 0;
        for (const [index, outcome] of outcomes.entries()) {
          const device = devices[index]!;
          if (outcome === 'accepted') {
            delivered += 1;
            await this.subscriptions.markSuccess(device.id, at);
          } else if (outcome === 'gone') {
            await this.subscriptions.delete(device.id);
          }
        }
        return { devices: devices.length, delivered };
      });
    } catch (error) {
      this.logger.error(
        `push notification failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return { devices: 0, delivered: 0 };
    }
  }
}
