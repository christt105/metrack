import type { Logger } from '../notify/Logger.js';
import type { ReleaseCheckRepository } from '../storage/repositories/ReleaseCheckRepository.js';
import type { ReleaseWriteBuffer } from '../storage/repositories/ReleaseWriteBuffer.js';
import type { AsyncUserScope } from '../users/AsyncUserScope.js';
import type { ReleaseTitleChecker } from './ReleaseTitleChecker.js';

export interface ScheduledReleaseChecksDeps {
  checks: Pick<ReleaseCheckRepository, 'due'>;
  scope: AsyncUserScope;
  /** Where a pass keeps its writes until it has looked at every due title. */
  newWrites: () => ReleaseWriteBuffer;
  /**
   * The checker for one user's due series: it reads their seasons and alerts once for all of `seriesIds` and
   * puts its writes in `writes`. Its store, notifier and logger are bound to that user.
   */
  checkerFor: (
    userId: number,
    seriesIds: readonly number[],
    writes: ReleaseWriteBuffer,
  ) => Promise<ReleaseTitleChecker>;
  logger: Logger;
  timeZone: string;
  /** Nothing is checked before this local hour, so alerts do not arrive at night. */
  notifyFromHour: number;
  /** The most titles one pass checks. */
  batchSize: number;
}
