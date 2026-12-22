import type { Collection } from '@metrack/domain';

/** Where a user's unsaved review of one item is kept on this device. */
export function reviewDraftKey(userId: number, collection: Collection, id: number): string {
  return `metrack.reviewDraft.${userId}.${collection}.${id}`;
}
