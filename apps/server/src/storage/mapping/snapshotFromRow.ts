import type { PlaytimeSnapshot } from '../repositories/PlaytimeSnapshot.js';
import type { Row } from './Row.js';

export function snapshotFromRow(row: Row): PlaytimeSnapshot {
  return {
    videogameId: Number(row.videogame_id),
    month: String(row.month),
    minutes: Number(row.minutes),
    recordedAt: String(row.recorded_at),
  };
}
