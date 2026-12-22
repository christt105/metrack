import type { GameType, Videogame } from '@metrack/domain';
import type { MediaTableSpec } from './MediaTableSpec.js';
import type { Row } from './Row.js';
import type { RowValues } from './RowValues.js';
import { num, parseList, text, trackingFromRow, trackingToRow } from './rowMapping.js';

function gameTypeOf(value: unknown): GameType | null {
  return value === 'dlc' || value === 'expansion' ? value : null;
}

const ENTRY_COLUMNS = [
  'note',
  'slug',
  'tags',
  'status',
  'started_at',
  'finished_at',
  'rating',
  'review',
  'rewatches',
  'pending_review',
  'time_spent_minutes',
  'achievements_unlocked',
  'achievements_total',
  'achievements_last_unlocked_at',
  'achievements_checked_at',
  'last_played_at',
  'achievement_unlocks',
  'parent_id',
];

function videogameToRow(g: Omit<Videogame, 'id'>): RowValues {
  return {
    igdb_id: g.igdbId,
    steam_appid: g.steamAppId,
    steamgriddb_id: g.steamGridDbId,
    title: g.title,
    game_type: g.gameType,
    parent_igdb_id: g.parentIgdbId,
    parent_id: g.parentId,
    release_date: g.releaseDate,
    overview: g.overview,
    genres: JSON.stringify(g.genres),
    developer: g.developer,
    platforms: JSON.stringify(g.platforms),
    note: g.note,
    time_spent_minutes: g.timeSpentMinutes,
    achievements_unlocked: g.achievementsUnlocked,
    achievements_total: g.achievementsTotal,
    achievements_last_unlocked_at: g.achievementsLastUnlockedAt,
    achievements_checked_at: g.achievementsCheckedAt,
    last_played_at: g.lastPlayedAt,
    achievement_unlocks:
      g.achievementUnlocks === null ? null : JSON.stringify(g.achievementUnlocks),
    cover: g.cover,
    banner: g.banner,
    slug: g.slug,
    tags: JSON.stringify(g.tags),
    ...trackingToRow(g),
  };
}

function videogameFromRow(row: Row): Videogame {
  return {
    id: Number(row.id),
    igdbId: num(row.igdb_id),
    steamAppId: text(row.steam_appid),
    steamGridDbId: num(row.steamgriddb_id),
    title: String(row.title),
    gameType: gameTypeOf(row.game_type),
    parentIgdbId: num(row.parent_igdb_id),
    parentId: num(row.parent_id),
    releaseDate: text(row.release_date),
    overview: text(row.overview),
    genres: parseList(row.genres),
    developer: text(row.developer),
    platforms: parseList(row.platforms),
    note: text(row.note),
    timeSpentMinutes: num(row.time_spent_minutes),
    achievementsUnlocked: num(row.achievements_unlocked),
    achievementsTotal: num(row.achievements_total),
    achievementsLastUnlockedAt: text(row.achievements_last_unlocked_at),
    achievementsCheckedAt: text(row.achievements_checked_at),
    lastPlayedAt: text(row.last_played_at),
    achievementUnlocks: row.achievement_unlocks == null ? null : parseList(row.achievement_unlocks),
    cover: text(row.cover),
    banner: text(row.banner),
    slug: text(row.slug),
    tags: parseList(row.tags),
    ...trackingFromRow(row),
  };
}

export const videogameTable: MediaTableSpec<Videogame> = {
  table: 'videogame',
  entryColumns: ENTRY_COLUMNS,
  catalogKeys: [['igdb_id']],
  relatedDeletes: [
    'DELETE FROM videogame_playtime_snapshot WHERE user_id = ? AND videogame_id = ?',
    'DELETE FROM videogame_playtime_day WHERE user_id = ? AND videogame_id = ?',
    "DELETE FROM time_entry WHERE user_id = ? AND kind = 'videogame' AND item_id = ?",
    'UPDATE videogame_entry SET parent_id = NULL WHERE user_id = ? AND parent_id = ?',
  ],
  ownable: true,
  toRow: videogameToRow,
  fromRow: videogameFromRow,
};
