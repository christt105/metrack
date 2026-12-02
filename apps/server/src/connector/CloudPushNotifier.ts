import type { Logger } from '../notify/Logger.js';
import type { Notifier } from '../notify/Notifier.js';
import type { NotifyOptions } from '../notify/NotifyOptions.js';
import type { CloudClient } from './CloudClient.js';

/**
 * Delivers one user's release alerts through the cloud, which sends them to the user's devices. A failed request
 * reports the alert as not delivered, so it stays pending.
 */
export class CloudPushNotifier implements Notifier {
  constructor(
    private readonly cloud: CloudClient,
    private readonly userId: number,
    private readonly logger: Logger,
  ) {}

  async notify(title: string, message: string, options?: NotifyOptions): Promise<boolean> {
    try {
      const { delivered } = await this.cloud.deliverAlert(this.userId, {
        title,
        message,
        ...(options?.imageUrl === undefined ? {} : { imageUrl: options.imageUrl }),
        ...(options?.url === undefined ? {} : { url: options.url }),
        ...(options?.tag === undefined ? {} : { tag: options.tag }),
      });
      return delivered;
    } catch (error) {
      this.logger.error(
        `release alerts: sending through the cloud failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}
