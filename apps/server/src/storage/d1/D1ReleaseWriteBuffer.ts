import type { NextEpisode } from '@metrack/domain';
import type { ReleaseWriteBuffer } from '../repositories/ReleaseWriteBuffer.js';
import type { D1Database } from './D1Database.js';
import type { D1PreparedStatement } from './D1PreparedStatement.js';
import { statement } from './d1Query.js';
import { NEXT_EPISODE_SQL } from './NEXT_EPISODE_SQL.js';
import { SCHEDULE_RELEASE_CHECK_SQL } from './SCHEDULE_RELEASE_CHECK_SQL.js';

/** Holds the next-episode and schedule writes of a batch of release checks and sends them in one D1 `batch`. */
export class D1ReleaseWriteBuffer implements ReleaseWriteBuffer {
  private readonly pending: D1PreparedStatement[] = [];

  constructor(private readonly db: D1Database) {}

  async setNextEpisode(
    seriesId: number,
    next: NextEpisode | null,
    checkedAt: string,
  ): Promise<void> {
    this.pending.push(
      statement(this.db, NEXT_EPISODE_SQL, [
        next?.seasonNumber ?? null,
        next?.episodeNumber ?? null,
        next?.airDate ?? null,
        next?.name ?? null,
        checkedAt,
        seriesId,
      ]),
    );
  }

  async schedule(
    userId: number,
    subjectType: 'series' | 'movie',
    subjectId: number,
    nextCheckAt: string,
  ): Promise<void> {
    this.pending.push(
      statement(this.db, SCHEDULE_RELEASE_CHECK_SQL, [userId, subjectType, subjectId, nextCheckAt]),
    );
  }

  async flush(): Promise<void> {
    if (this.pending.length === 0) return;
    const statements = this.pending.splice(0);
    await this.db.batch(statements);
  }
}
