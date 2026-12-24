import type { MediaStatus } from '@metrack/domain';

/** Whether moving to `next` would complete a title that has no finish date yet. */
export function needsFinishDate(
  current: { status: MediaStatus; finishedAt: string | null },
  next: unknown,
): boolean {
  return next === 'completed' && current.status !== 'completed' && current.finishedAt === null;
}
