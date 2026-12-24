import type { DueActivity } from './DueActivity.js';
import type { DueActivityLimits } from './DueActivityLimits.js';
import type { DueFeedback } from './DueFeedback.js';
import type { EntryTitle } from './EntryTitle.js';
import type { FeedbackItem } from './FeedbackItem.js';

/**
 * What the community notifications still have to tell, and to whom. Only users with a device and with that kind of
 * notification on are ever due, and only for entries others may see. It acts on any user, for the scheduled job. What
 * is due has to be claimed before it is told: a claim marks it as told, and of several overlapping claims only one wins.
 */
export interface CommunityPushRepository {
  /** The user who has waited longest for comments and reactions newer than `oldest`. */
  nextFeedback(oldest: string): Promise<DueFeedback | undefined>;
  /** Undefined when the owner no longer has the entry. */
  title(item: FeedbackItem): Promise<EntryTitle | undefined>;
  /**
   * Marks the items as told to the user, without touching what others are still to be told, and returns the ones this
   * call won.
   */
  claimFeedback(due: DueFeedback, at: string): Promise<FeedbackItem[]>;
  nextActivity(limits: DueActivityLimits): Promise<DueActivity | undefined>;
  /** Marks the activity as told to the user. False when another call won it. */
  claimActivity(due: DueActivity, at: string): Promise<boolean>;
}
