import type { ConnectorSilenceRepository } from '../repositories/ConnectorSilenceRepository.js';
import type { ConnectorSilenceState } from '../repositories/ConnectorSilenceState.js';
import type { D1Database } from './D1Database.js';
import { execute, queryFirst } from './d1Query.js';

export class D1ConnectorSilenceRepository implements ConnectorSilenceRepository {
  constructor(private readonly db: D1Database) {}

  async state(userId: number): Promise<ConnectorSilenceState> {
    const row = await queryFirst(
      this.db,
      `SELECT
         (SELECT MAX(COALESCE(last_used_at, created_at)) FROM api_token WHERE scope = 'connector') AS last_seen_at,
         (SELECT alerted_at FROM connector_silence WHERE user_id = ?) AS alerted_at`,
      userId,
    );
    return {
      lastSeenAt: row?.last_seen_at == null ? null : String(row.last_seen_at),
      alertedAt: row?.alerted_at == null ? null : String(row.alerted_at),
    };
  }

  async markAlerted(userId: number, at: string): Promise<void> {
    await execute(
      this.db,
      'INSERT OR REPLACE INTO connector_silence (user_id, alerted_at) VALUES (?, ?)',
      userId,
      at,
    );
  }

  async clearAlerted(userId: number): Promise<void> {
    await execute(this.db, 'DELETE FROM connector_silence WHERE user_id = ?', userId);
  }
}
