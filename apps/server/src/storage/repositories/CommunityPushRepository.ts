import type { DueActivity } from './DueActivity.js';
import type { DueActivityLimits } from './DueActivityLimits.js';
import type { DueFeedback } from './DueFeedback.js';
import type { EntryTitle } from './EntryTitle.js';
import type { FeedbackItem } from './FeedbackItem.js';

/**
 * What the community notifications still have to tell, and to whom. Only users with a device and with that kind of
 * notification on are ever due, and only for entries others may see. It acts on any user, for the scheduled job.
 */
export interface CommunityPushRepository {
  /** The user who has waited longest for comments and reactions newer than `oldest`. */
  nextFeedback(oldest: string): Promise<DueFeedback | undefined>;
  /** Undefined when the owner no longer has the entry. */
  title(item: FeedbackItem): Promise<EntryTitle | undefined>;
  /** Remembers that the user was told about the items, without touching what others are still to be told. */
  markFeedback(userId: number, items: readonly FeedbackItem[], at: string): Promise<void>;
  nextActivity(limits: DueActivityLimits): Promise<DueActivity | undefined>;
  /** Remembers that the user was told about the activity of those people. */
  markActivity(userId: number, followeeIds: readonly number[], at: string): Promise<void>;
}
