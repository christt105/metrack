import { ACTIVITY_RETENTION_DAYS, communityDay, shiftDay } from '@metrack/domain';
import type { Logger } from '../notify/Logger.js';
import type { ActivityRepository } from '../storage/repositories/ActivityRepository.js';

export async function pruneCommunityActivity(
  repository: ActivityRepository,
  logger: Logger,
  now = new Date(),
): Promise<void> {
  const oldest = shiftDay(communityDay(now.toISOString()), -ACTIVITY_RETENTION_DAYS);
  try {
    await repository.prune(oldest);
  } catch (error) {
    logger.error(`community activity cleanup failed: ${String(error)}`);
  }
}
