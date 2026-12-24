import type { Language } from '@metrack/domain';
import type { FeedbackItem } from './FeedbackItem.js';

/** The comments and reactions one user has not been told about, oldest first. */
export interface DueFeedback {
  userId: number;
  language: Language;
  /** Up to when the user was told about the entries of others where they commented, empty if never. */
  threadMark: string;
  items: FeedbackItem[];
}
