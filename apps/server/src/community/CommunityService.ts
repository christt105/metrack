import {
  ACTIVITY_RETENTION_DAYS,
  communityDay,
  groupActivity,
  shiftDay,
  type CommunityFeed,
  type CommunityPerson,
  type CommunityProfile,
} from '@metrack/domain';
import { ApiError } from '../api/ApiError.js';
import { ACTIVITY_DENSE_LIMIT, ACTIVITY_PAGE_LIMIT } from '../storage/mapping/communitySql.js';
import type { ActivityRepository } from '../storage/repositories/ActivityRepository.js';

const PAGE_DAYS = 14;

export class CommunityService {
  constructor(
    private readonly repository: ActivityRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  people(viewer: number): Promise<CommunityPerson[]> {
    return this.repository.people(viewer);
  }

  async follow(viewer: number, userId: number, following: boolean): Promise<void> {
    if (
      !(await this.repository.setFollowing(viewer, userId, following, this.now().toISOString()))
    ) {
      throw ApiError.notFound();
    }
  }

  async profile(viewer: number, handle: string, from?: string): Promise<CommunityProfile> {
    const person = await this.repository.person(viewer, handle);
    if (!person) throw ApiError.notFound();
    return { person, feed: await this.feed(viewer, from, person.id) };
  }

  async feed(viewer: number, from?: string, userId: number | null = null): Promise<CommunityFeed> {
    const today = communityDay(this.now().toISOString());
    const oldest = shiftDay(today, -ACTIVITY_RETENTION_DAYS);
    const end = from && from < today ? from : today;
    if (end < oldest) return { entries: [], next: null };
    const first = shiftDay(end, 1 - PAGE_DAYS);
    const start = first > oldest ? first : oldest;
    const rows = await this.repository.rows(viewer, userId, start, end);
    const boundary = rows[ACTIVITY_PAGE_LIMIT - 1]?.day;
    if (boundary && rows[ACTIVITY_PAGE_LIMIT]?.day === boundary) {
      if (rows[0]?.day !== boundary) {
        return {
          entries: groupActivity(
            rows.slice(0, ACTIVITY_PAGE_LIMIT).filter(({ day }) => day !== boundary),
          ),
          next: boundary,
        };
      }
      const dayRows = rows.slice(0, ACTIVITY_DENSE_LIMIT).filter(({ day }) => day === boundary);
      return {
        entries: groupActivity(dayRows),
        next: boundary > oldest ? shiftDay(boundary, -1) : null,
        ...(rows[ACTIVITY_DENSE_LIMIT]?.day === boundary ? { truncatedDay: boundary } : {}),
      };
    }
    const following = rows[ACTIVITY_PAGE_LIMIT];
    if (following) {
      return { entries: groupActivity(rows.slice(0, ACTIVITY_PAGE_LIMIT)), next: following.day };
    }
    return { entries: groupActivity(rows), next: start > oldest ? shiftDay(start, -1) : null };
  }
}
