import { FailureAlert } from '../connector/FailureAlert.js';
import type { Logger } from '../notify/Logger.js';
import type { Notifier } from '../notify/Notifier.js';
import type { CloudImageVariants } from './CloudImageVariants.js';
import type { CloudImageVariantsResult } from './CloudImageVariantsResult.js';
import { formatCloudImageVariantsResult } from './formatCloudImageVariantsResult.js';

/**
 * One run of the cloud image variants, logged. Failures are rethrown after counting them; after three in a row
 * the notifier is told once, and once more when a run works again.
 */
export class CloudImageVariantsJob {
  private failures = 0;
  private readonly alert: FailureAlert;

  constructor(
    private readonly variants: CloudImageVariants,
    notifier: Notifier,
    private readonly logger: Logger,
  ) {
    this.alert = new FailureAlert(notifier, 'the cloud image variants');
  }

  /** Failures in a row so far. */
  get consecutiveFailures(): number {
    return this.failures;
  }

  async run(): Promise<CloudImageVariantsResult> {
    try {
      const result = await this.variants.run(true);
      this.logger.info(formatCloudImageVariantsResult(result));
      if (result.failed > 0)
        throw new Error(`${result.failed} image(s) could not get their variants`);
      this.failures = 0;
      await this.alert.recovered();
      return result;
    } catch (error) {
      this.failures += 1;
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`cloud image variants failed (attempt ${this.failures}): ${reason}`);
      await this.alert.failed(this.failures, reason);
      throw error;
    }
  }
}
