import type { ClaimedCommunityNews } from './ClaimedCommunityNews.js';

/**
 * What one look for news found. `more` says whether to look again: there was something, even if another call claimed
 * it first and `claimed` is null.
 */
export interface CommunityNewsClaim {
  claimed: ClaimedCommunityNews | null;
  more: boolean;
}
