import type { CommunityFeed } from './CommunityFeed.js';
import type { CommunityPerson } from './CommunityPerson.js';
import type { WatchingSeries } from './WatchingSeries.js';

export interface CommunityProfile {
  person: CommunityPerson;
  /** The series they are watching, the one with the latest viewing first; empty on the older pages of the feed. */
  watching: WatchingSeries[];
  feed: CommunityFeed;
}
