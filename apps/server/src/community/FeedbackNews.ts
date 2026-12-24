import type { ActivityCollection, Language } from '@metrack/domain';
import type { EntryTitle } from '../storage/repositories/EntryTitle.js';
import type { FeedbackItem } from '../storage/repositories/FeedbackItem.js';

/** What a notification about comments and reactions says. */
export interface FeedbackNews {
  kind: 'feedback';
  language: Language;
  /** How many comments and reactions there are on the user's entries, and comments on those of others. */
  comments: number;
  reactions: number;
  threads: number;
  /** The entry they are all on, null when they are on several. */
  entry: (EntryTitle & { handle: string; collection: ActivityCollection; itemId: number }) | null;
  /** The comment or reaction itself when there is only one. */
  only: Pick<FeedbackItem, 'kind' | 'author' | 'owner' | 'body' | 'emoji'> | null;
}
