import { playtimeDayFromRow } from '../mapping/playtimeDayFromRow.js';
import { snapshotFromRow } from '../mapping/snapshotFromRow.js';
import { achievementsCandidateFromRow } from '../mapping/achievementsCandidateFromRow.js';
import {
  ACHIEVEMENTS_BACKLOG_SQL,
  DUE_USERS_SQL,
  GAME_SNAPSHOTS_SQL,
  LIST_DAYS_SQL,
  LIST_SNAPSHOTS_SQL,
  MARK_REFRESHED_SQL,
  MONTH_SNAPSHOTS_SQL,
} from '../mapping/steamLibrarySql.js';
import { steamLibraryStatements } from '../mapping/steamLibraryStatements.js';
import type { PlaytimeDay } from '../repositories/PlaytimeDay.js';
import type { PlaytimeSnapshot } from '../repositories/PlaytimeSnapshot.js';
import type { SteamAchievementsCandidate } from '../repositories/SteamAchievementsCandidate.js';
import type { SteamLibraryRepository } from '../repositories/SteamLibraryRepository.js';
import type { SteamLibraryUpdate } from '../repositories/SteamLibraryUpdate.js';
import type { D1Database } from './D1Database.js';
import { execute, queryAll, statement } from './d1Query.js';

const MAX_STATEMENTS_PER_BATCH = 200;

export class D1SteamLibraryRepository implements SteamLibraryRepository {
  constructor(private readonly db: D1Database) {}

  async apply(userId: number, updates: readonly SteamLibraryUpdate[], at: string): Promise<void> {
    const statements = steamLibraryStatements(userId, updates, at).map(({ sql, params }) =>
      statement(this.db, sql, params),
    );
    for (let start = 0; start < statements.length; start += MAX_STATEMENTS_PER_BATCH) {
      await this.db.batch(statements.slice(start, start + MAX_STATEMENTS_PER_BATCH));
    }
  }

  async snapshots(userId: number): Promise<PlaytimeSnapshot[]> {
    return (await queryAll(this.db, LIST_SNAPSHOTS_SQL, userId)).map(snapshotFromRow);
  }

  async playtimeDays(userId: number): Promise<PlaytimeDay[]> {
    return (await queryAll(this.db, LIST_DAYS_SQL, userId)).map(playtimeDayFromRow);
  }

  async gameSnapshots(userId: number, videogameId: number): Promise<PlaytimeSnapshot[]> {
    return (await queryAll(this.db, GAME_SNAPSHOTS_SQL, userId, videogameId)).map(snapshotFromRow);
  }

  async monthSnapshots(userId: number, month: string): Promise<Map<number, number>> {
    const rows = await queryAll(this.db, MONTH_SNAPSHOTS_SQL, userId, month);
    return new Map(rows.map((row) => [Number(row.videogame_id), Number(row.minutes)]));
  }

  async dueUsers(before: string, limit: number): Promise<number[]> {
    return (await queryAll(this.db, DUE_USERS_SQL, before, limit)).map((row) =>
      Number(row.user_id),
    );
  }

  async achievementsBacklog(
    retryBefore: string,
    limit: number,
  ): Promise<SteamAchievementsCandidate[]> {
    return (await queryAll(this.db, ACHIEVEMENTS_BACKLOG_SQL, retryBefore, limit)).map(
      achievementsCandidateFromRow,
    );
  }

  async markRefreshed(userId: number, at: string): Promise<void> {
    await execute(this.db, MARK_REFRESHED_SQL, userId, at);
  }
}
