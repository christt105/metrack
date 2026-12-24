import { buildActivityPush } from './buildActivityPush.js';
import { buildFeedbackPush } from './buildFeedbackPush.js';
import type { CommunityNews } from './CommunityNews.js';
import type { CommunityPush } from './CommunityPush.js';

/** Puts the news into words, in the language of the user. */
export function buildCommunityPush(news: CommunityNews): CommunityPush {
  return news.kind === 'feedback' ? buildFeedbackPush(news) : buildActivityPush(news);
}
