import type { ReleaseSource } from '../alerts/ReleaseSource.js';
import type { Notifier } from '../notify/Notifier.js';
import type { Logger } from '../notify/Logger.js';
import type { D1Database } from '../storage/d1/D1Database.js';
import type { Repositories } from '../storage/repositories/Repositories.js';
import type { AsyncUserScope } from '../users/AsyncUserScope.js';

export interface ReleaseChecksSetup {
  db: D1Database;
  scope: AsyncUserScope;
  repositories: Repositories;
  source: ReleaseSource;
  /** The notifier that delivers one user's alerts. */
  notifierFor: (userId: number) => Notifier;
  logger: Logger;
  timeZone: string;
  notifyFromHour: number;
  batchSize: number;
}
