import type { ActivityGroup } from './ActivityGroup.js';

export interface CommunityFeed {
  entries: ActivityGroup[];
  next: string | null;
  truncatedDay?: string;
}
