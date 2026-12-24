import type { ActivityCollection, ReactionEmoji } from '@metrack/domain';

/**
 * A comment or a reaction to tell someone about: left on their own entry (`comment`, `reaction`) or written on
 * someone else's entry after they commented there (`thread`).
 */
export interface FeedbackItem {
  kind: 'comment' | 'reaction' | 'thread';
  /** The comment, null for a reaction. */
  commentId: number | null;
  owner: { id: number; name: string; handle: string };
  collection: ActivityCollection;
  itemId: number;
  author: { id: number; name: string };
  /** The first characters of the comment, null for a reaction. */
  body: string | null;
  emoji: ReactionEmoji | null;
  createdAt: string;
}
