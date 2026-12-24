import type { Logger } from '../notify/Logger.js';
import type { Notifier } from '../notify/Notifier.js';
import type { ConnectorSilenceRepository } from '../storage/repositories/ConnectorSilenceRepository.js';

/**
 * How long the connector may stay silent before the owner is warned. It calls the cloud on every full pass (every
 * 6 hours by default) and on every webhook sync, so 13 hours means two missed passes plus an hour of margin for
 * the hourly tick.
 */
export const CONNECTOR_SILENCE_THRESHOLD_MS = 13 * 3_600_000;

const SILENT_TITLE = 'El conector de metrack no da señales';
const SILENT_BODY =
  'Hace más de 13 horas que el conector de casa no habla con la nube. Puede que el servidor esté apagado o sin red.';
const BACK_TITLE = 'El conector de metrack ha vuelto';
const BACK_BODY = 'El conector de casa vuelve a hablar con la nube.';

/**
 * Warns the owner by Web Push when no `connector` token has been used for `CONNECTOR_SILENCE_THRESHOLD_MS`, once
 * per outage, and tells them when it is back. The warning is remembered only after a device accepted it, so a
 * tick that cannot deliver tries again on the next one. Costs one D1 query when nothing changes. Without a
 * connector token it does nothing. It never rejects, and resolves to whether a warning stands.
 */
export class ConnectorSilenceWatch {
  constructor(
    private readonly userId: number,
    private readonly repository: ConnectorSilenceRepository,
    private readonly notifier: Notifier,
    private readonly logger: Logger,
  ) {}

  async run(now: Date): Promise<boolean> {
    try {
      const { lastSeenAt, alertedAt } = await this.repository.state(this.userId);
      if (lastSeenAt === null) {
        if (alertedAt !== null) await this.repository.clearAlerted(this.userId);
        return false;
      }
      const silent = now.getTime() - Date.parse(lastSeenAt) >= CONNECTOR_SILENCE_THRESHOLD_MS;
      if (silent && alertedAt === null) {
        const delivered = await this.notifier.notify(SILENT_TITLE, SILENT_BODY, {
          url: '/',
          tag: 'connector-silence',
        });
        if (delivered) await this.repository.markAlerted(this.userId, now.toISOString());
        this.logger.info(`connector silent since ${lastSeenAt}: warning delivered=${delivered}`);
        return delivered;
      }
      if (!silent && alertedAt !== null) {
        await this.repository.clearAlerted(this.userId);
        await this.notifier.notify(BACK_TITLE, BACK_BODY, { url: '/', tag: 'connector-silence' });
        this.logger.info('connector back: recovery notice sent');
      }
      return silent;
    } catch (error) {
      this.logger.error(
        `connector silence check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}
