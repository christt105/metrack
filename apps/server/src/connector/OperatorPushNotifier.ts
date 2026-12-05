import type { Logger } from '../notify/Logger.js';
import type { Notifier } from '../notify/Notifier.js';
import type { NotifyOptions } from '../notify/NotifyOptions.js';
import { buildPushMessage } from '../push/buildPushMessage.js';
import type { WebPushSender } from '../push/WebPushSender.js';
import type { OperatorDeviceStore } from './OperatorDeviceStore.js';

/**
 * Sends the operator's alerts straight to the push service of each of the owner's devices cached in `store`, without
 * going through the cloud, so an alert about the cloud still gets out. It reports delivery when at least one service
 * accepted the message and forgets the devices a service says are gone. Without a sender or a cached device it hands the
 * alert to `fallback`.
 */
export class OperatorPushNotifier implements Notifier {
  constructor(
    private readonly store: OperatorDeviceStore,
    private readonly sender: WebPushSender | undefined,
    private readonly fallback: Notifier,
    private readonly logger: Logger,
  ) {}

  async notify(title: string, message: string, options?: NotifyOptions): Promise<boolean> {
    try {
      const sender = this.sender;
      const devices = sender ? this.store.read() : [];
      if (!sender || devices.length === 0)
        return await this.fallback.notify(title, message, options);
      const body = buildPushMessage(title, message, options);
      const outcomes = await Promise.all(devices.map((device) => sender.send(device, body)));
      let delivered = 0;
      for (const [index, outcome] of outcomes.entries()) {
        if (outcome === 'accepted') delivered += 1;
        else if (outcome === 'gone') this.store.remove(devices[index]!.endpoint);
      }
      return delivered > 0;
    } catch (error) {
      this.logger.error(
        `operator push failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}
