import type {
  CommunityPerson,
  EntryComment,
  Language,
  ReactionCounts,
  ReactionEmoji,
} from '@metrack/domain';

/** What others said about one visible entry, as one viewer sees it. */
export interface EntryThread {
  owner: Pick<CommunityPerson, 'id' | 'name' | 'handle' | 'avatar'>;
  /** The language the owner's pages are written in. */
  language: Language;
  comments: EntryComment[];
  reactions: ReactionCounts;
  myReaction: ReactionEmoji | null;
}
