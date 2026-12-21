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
import { ACTIVITY_PAGE_LIMIT } from '../storage/mapping/communitySql.js';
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
    const last = rows.at(-1)?.day;
    if (rows.length === ACTIVITY_PAGE_LIMIT && last) {
      if (rows[0]?.day !== last) {
        return { entries: groupActivity(rows.filter(({ day }) => day !== last)), next: last };
      }
      let offset = rows.length;
      while (true) {
        const batch = await this.repository.rows(viewer, userId, last, last, offset);
        rows.push(...batch);
        if (batch.length < ACTIVITY_PAGE_LIMIT) break;
        offset += batch.length;
      }
      return { entries: groupActivity(rows), next: last > oldest ? shiftDay(last, -1) : null };
    }
    return { entries: groupActivity(rows), next: start > oldest ? shiftDay(start, -1) : null };
  }
}
