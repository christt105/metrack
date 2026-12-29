import type { PublicComments } from '@metrack/domain';
import { renderComment } from '@metrack/site';
import type { PublicThread } from './PublicThread.js';

export function renderPublicThread({ comments, reactions }: PublicThread): PublicComments {
  return {
    comments: comments.map(({ author, body, day, edited }) => ({
      author,
      html: renderComment(body),
      day,
      edited,
    })),
    reactions,
  };
}
