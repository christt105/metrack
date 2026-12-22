import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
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

export class SqliteSteamLibraryRepository implements SteamLibraryRepository {
  constructor(private readonly db: DatabaseSync) {}

  async apply(userId: number, updates: readonly SteamLibraryUpdate[], at: string): Promise<void> {
    const statements = steamLibraryStatements(userId, updates, at);
    if (statements.length === 0) return;
    this.db.exec('SAVEPOINT steam_library');
    try {
      for (const { sql, params } of statements) {
        this.db.prepare(sql).run(...(params as SQLInputValue[]));
      }
      this.db.exec('RELEASE steam_library');
    } catch (error) {
      this.db.exec('ROLLBACK TO steam_library');
      this.db.exec('RELEASE steam_library');
      throw error;
    }
  }

  async snapshots(userId: number): Promise<PlaytimeSnapshot[]> {
    return this.db.prepare(LIST_SNAPSHOTS_SQL).all(userId).map(snapshotFromRow);
  }

  async playtimeDays(userId: number): Promise<PlaytimeDay[]> {
    return this.db.prepare(LIST_DAYS_SQL).all(userId).map(playtimeDayFromRow);
  }

  async gameSnapshots(userId: number, videogameId: number): Promise<PlaytimeSnapshot[]> {
    return this.db.prepare(GAME_SNAPSHOTS_SQL).all(userId, videogameId).map(snapshotFromRow);
  }

  async monthSnapshots(userId: number, month: string): Promise<Map<number, number>> {
    const rows = this.db.prepare(MONTH_SNAPSHOTS_SQL).all(userId, month);
    return new Map(rows.map((row) => [Number(row.videogame_id), Number(row.minutes)]));
  }

  async dueUsers(before: string, limit: number): Promise<number[]> {
    return this.db
      .prepare(DUE_USERS_SQL)
      .all(before, limit)
      .map((row) => Number(row.user_id));
  }

  async achievementsBacklog(
    retryBefore: string,
    limit: number,
  ): Promise<SteamAchievementsCandidate[]> {
    return this.db
      .prepare(ACHIEVEMENTS_BACKLOG_SQL)
      .all(retryBefore, limit)
      .map(achievementsCandidateFromRow);
  }

  async markRefreshed(userId: number, at: string): Promise<void> {
    this.db.prepare(MARK_REFRESHED_SQL).run(userId, at);
  }
}
