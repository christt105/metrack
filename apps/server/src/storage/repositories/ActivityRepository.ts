import type { ActivityRow, CommunityPerson } from '@metrack/domain';
import type { ExportedFollow } from './ExportedFollow.js';
import type { StoredActivity } from './StoredActivity.js';

export interface ActivityRepository {
  people(viewer: number): Promise<CommunityPerson[]>;
  person(viewer: number, handle: string): Promise<CommunityPerson | undefined>;
  setFollowing(
    viewer: number,
    userId: number,
    following: boolean,
    createdAt: string,
  ): Promise<boolean>;
  rows(
    viewer: number,
    userId: number | null,
    from: string,
    through: string,
    offset?: number,
  ): Promise<ActivityRow[]>;
  follows(userId: number): Promise<ExportedFollow[]>;
  activity(userId: number): Promise<StoredActivity[]>;
  prune(before: string): Promise<void>;
}
