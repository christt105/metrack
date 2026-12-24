import type { CommunityNews } from './CommunityNews.js';

/** News marked as told to a user, which only whoever claimed them may send. */
export interface ClaimedCommunityNews {
  userId: number;
  news: CommunityNews;
}
