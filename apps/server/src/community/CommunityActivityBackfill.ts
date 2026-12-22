import {
  ACTIVITY_BACKFILL_DAYS,
  communityDay,
  shiftDay,
  type ActivityCollection,
} from '@metrack/domain';
import { ApiError } from '../api/ApiError.js';
import type { SeriesWatchTracker } from '../seasons/SeriesWatchTracker.js';
import type { ActivityRepository } from '../storage/repositories/ActivityRepository.js';
import type { DatedEntry } from '../storage/repositories/DatedEntry.js';
import type { MissingActivity } from '../storage/repositories/MissingActivity.js';
import type { UserRepository } from '../storage/repositories/UserRepository.js';
import type { UserScope } from '../users/UserScope.js';
import { ActivityRecorder } from './ActivityRecorder.js';
import type { ActivityRecording } from './ActivityRecording.js';
import type { CommunityBackfillBatch } from './CommunityBackfillBatch.js';
import type { CommunityBackfillLimits } from './CommunityBackfillLimits.js';
import type { CommunityBackfillRequest } from './CommunityBackfillRequest.js';

const SOURCES: readonly ActivityCollection[] = ['movie', 'season', 'videogame', 'book', 'series'];

/**
 * Creates the community activity of the last `ACTIVITY_BACKFILL_DAYS` days that was never recorded, from the dates
 * already stored in the library. Each call handles one page of one user's titles and answers where the next one
 * starts. Stored activity is never changed, so running it again adds nothing. Rows are stamped at noon of their day,
 * so old activity never looks newly recorded.
 */
export class CommunityActivityBackfill {
  private readonly recorder = new ActivityRecorder();

  constructor(
    private readonly users: Pick<UserRepository, 'list'>,
    private readonly activity: Pick<ActivityRepository, 'datedEntries' | 'addMissing'>,
    private readonly tracker: Pick<SeriesWatchTracker, 'load'>,
    private readonly scope: UserScope,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async runCatchUp(
    { userId, cursor, dryRun }: CommunityBackfillRequest,
    limits: CommunityBackfillLimits,
  ): Promise<CommunityBackfillBatch> {
    const users = (await this.users.list())
      .filter(({ id }) => userId === undefined || id === userId)
      .sort((a, b) => a.id - b.id);
    if (userId !== undefined && users.length === 0) throw ApiError.notFound();
    const index = users.findIndex(({ id }) => id >= (cursor?.userId ?? 0));
    const user = users[index];
    if (!user) return { processed: 0, more: false, user: null, activities: 0, next: null };

    const now = this.now();
    const days = backfillDays(now);
    const resumed = cursor?.userId === user.id ? cursor : undefined;
    const first = resumed ? SOURCES.indexOf(resumed.source) : 0;
    const following = users[index + 1];
    const nextUser = following ? { userId: following.id, source: SOURCES[0]!, after: 0 } : null;
    for (const [offset, source] of SOURCES.slice(first).entries()) {
      const limit = source === 'series' ? limits.series : limits.entries;
      const after = offset === 0 ? (resumed?.after ?? 0) : 0;
      const listed = await this.activity.datedEntries(user.id, source, days, after, limit + 1);
      const page = listed.slice(0, limit);
      const last = page.at(-1);
      if (!last) continue;
      const rows = await this.scope.run(user.id, () => this.missing(source, page, now));
      const activities = await this.activity.addMissing(user.id, source, rows, dryRun);
      const nextSource = SOURCES[first + offset + 1];
      const next =
        listed.length > limit
          ? { userId: user.id, source, after: last.id }
          : nextSource
            ? { userId: user.id, source: nextSource, after: 0 }
            : nextUser;
      return {
        processed: page.length,
        more: next !== null,
        user: { id: user.id, name: user.name },
        activities,
        next,
      };
    }
    return {
      processed: 0,
      more: nextUser !== null,
      user: { id: user.id, name: user.name },
      activities: 0,
      next: nextUser,
    };
  }

  private async missing(
    source: ActivityCollection,
    page: readonly DatedEntry[],
    now: Date,
  ): Promise<MissingActivity[]> {
    const rows: MissingActivity[] = [];
    for (const entry of page) {
      if (source !== 'series') {
        const { finishedAt, rewatches } = entry;
        const recording = this.recorder.entry(
          undefined,
          { finishedAt, rewatches },
          now,
          ACTIVITY_BACKFILL_DAYS,
        );
        rows.push(...toRows(source, entry.id, recording, entry.id, entry.version));
        continue;
      }
      const { watches, placement, positions, version } = await this.tracker.load(entry.id);
      if (!watches || version === null) continue;
      const { activity } = this.recorder.watches(
        {},
        watches,
        placement,
        now,
        positions,
        [],
        ACTIVITY_BACKFILL_DAYS,
      );
      for (const recording of activity) {
        rows.push(...toRows('season', recording.seasonId, recording, entry.id, version));
      }
    }
    return rows;
  }
}

function backfillDays(now: Date): string[] {
  const today = communityDay(now.toISOString());
  return Array.from({ length: ACTIVITY_BACKFILL_DAYS + 1 }, (_, index) =>
    shiftDay(today, 1 - index),
  );
}

function toRows(
  collection: ActivityCollection,
  itemId: number,
  { changes, updatedAt }: ActivityRecording,
  sourceId: number,
  sourceVersion: string | number,
): MissingActivity[] {
  return changes.flatMap(({ kind, day, value }) => {
    if (day === null || value === null) return [];
    const noon = `${day}T12:00:00.000Z`;
    return [
      {
        kind,
        collection,
        itemId,
        day,
        ...value,
        updatedAt: noon < updatedAt ? noon : updatedAt,
        sourceId,
        sourceVersion,
      },
    ];
  });
}
