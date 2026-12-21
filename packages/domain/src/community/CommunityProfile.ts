import type { CommunityFeed } from './CommunityFeed.js';
import type { CommunityPerson } from './CommunityPerson.js';

export interface CommunityProfile {
  person: CommunityPerson;
  feed: CommunityFeed;
}
