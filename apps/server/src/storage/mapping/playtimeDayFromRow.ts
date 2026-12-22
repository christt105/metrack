import type { PlaytimeDay } from '../repositories/PlaytimeDay.js';
import type { Row } from './Row.js';

export function playtimeDayFromRow(row: Row): PlaytimeDay {
  return {
    videogameId: Number(row.videogame_id),
    day: String(row.day),
    minutes: Number(row.minutes),
  };
}
