import type { PublicComment } from './PublicComment.js';
import type { ReactionCounts } from './ReactionCounts.js';

/** What a public item page loads apart from its cached HTML. */
export interface PublicComments {
  comments: PublicComment[];
  reactions: ReactionCounts;
}
