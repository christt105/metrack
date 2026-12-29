import type { PublicComments, ReactionCounts } from '@metrack/domain';

/** What visitors are shown of one entry's thread, before the comments are rendered. */
export interface PublicThread {
  comments: (Omit<PublicComments['comments'][number], 'html'> & { body: string })[];
  reactions: ReactionCounts;
}
