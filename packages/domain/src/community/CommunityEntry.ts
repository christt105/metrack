import type { CommunityPerson } from './CommunityPerson.js';
import type { EntryComment } from './EntryComment.js';
import type { EntryDetail } from './EntryDetail.js';
import type { ReactionCounts } from './ReactionCounts.js';
import type { ReactionEmoji } from './ReactionEmoji.js';

/** One entry of a visible person with what others said about it. */
export interface CommunityEntry extends EntryDetail {
  person: Pick<CommunityPerson, 'id' | 'name' | 'handle' | 'avatar'>;
  comments: EntryComment[];
  reactions: ReactionCounts;
  myReaction: ReactionEmoji | null;
}
