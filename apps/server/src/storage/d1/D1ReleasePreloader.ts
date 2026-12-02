import type { AlertKey, Season } from '@metrack/domain';
import type { UserScope } from '../../users/UserScope.js';
import { alertKeyFromRow } from '../mapping/alertFromRow.js';
import { placeholders } from '../mapping/mediaTableSql.js';
import type { ReleasePreload } from '../repositories/ReleasePreload.js';
import type { ReleasePreloader } from '../repositories/ReleasePreloader.js';
import type { D1Database } from './D1Database.js';
import type { D1SeasonRepository } from './D1SeasonRepository.js';
import { statement } from './d1Query.js';

/** Reads the orderings, seasons and alert keys of a few series in one D1 `batch`. */
export class D1ReleasePreloader implements ReleasePreloader {
  constructor(
    private readonly db: D1Database,
    private readonly scope: UserScope,
    private readonly seasons: D1SeasonRepository,
  ) {}

  async load(seriesIds: readonly number[]): Promise<ReleasePreload> {
    const marks = placeholders(seriesIds.length);
    const [groups, seasonRows, alerts] = await this.db.batch([
      statement(
        this.db,
        `SELECT DISTINCT series_id, COALESCE(tmdb_episode_group, '') AS episode_group FROM series_entry WHERE series_id IN (${marks})`,
        seriesIds,
      ),
      this.seasons.allOrderingsStatement(seriesIds),
      statement(
        this.db,
        `SELECT subject_type, subject_id, kind FROM release_alert
          WHERE user_id = ? AND subject_type = 'season'
            AND subject_id IN (SELECT id FROM season WHERE series_id IN (${marks}))`,
        [this.scope.userId(), ...seriesIds],
      ),
    ]);
    const groupsBySeries = new Map<number, string[]>();
    for (const row of groups?.results ?? []) {
      const seriesId = Number(row.series_id);
      groupsBySeries.set(seriesId, [
        ...(groupsBySeries.get(seriesId) ?? []),
        String(row.episode_group),
      ]);
    }
    const seasonsBySeries = new Map<number, Season[]>();
    for (const season of this.seasons.decodeSeasons(seasonRows?.results ?? [])) {
      seasonsBySeries.set(season.seriesId, [
        ...(seasonsBySeries.get(season.seriesId) ?? []),
        season,
      ]);
    }
    const keysBySeason = new Map<number, AlertKey[]>();
    for (const row of alerts?.results ?? []) {
      const key = alertKeyFromRow(row);
      keysBySeason.set(key.subjectId, [...(keysBySeason.get(key.subjectId) ?? []), key]);
    }
    return { groups: groupsBySeries, seasons: seasonsBySeries, alertKeys: keysBySeason };
  }
}
