import type { ActivityCollection, ReactionEmoji } from '@metrack/domain';

/** A reaction a user left on an entry of `ownerId`. */
export interface ExportedReaction {
  ownerId: number;
  collection: ActivityCollection;
  itemId: number;
  emoji: ReactionEmoji;
  createdAt: string;
}
