import type { Language } from '@metrack/domain';
import type { FeedbackItem } from './FeedbackItem.js';

/** The comments and reactions one user has not been told about, oldest first. */
export interface DueFeedback {
  userId: number;
  language: Language;
  items: FeedbackItem[];
}
