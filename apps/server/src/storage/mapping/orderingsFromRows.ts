import type { SeasonOrderingNotice } from '@metrack/domain';
import type { Row } from './Row.js';

/** The orderings of the rows, with the regular seasons always present and first, and `null` standing for them. */
export function orderingsFromRows(rows: readonly Row[]): (string | null)[] {
  const groups = new Set(rows.map((row) => String(row.episode_group)));
  groups.add('');
  return [...groups].sort().map((group) => (group === '' ? null : group));
}

/** How many distinct orderings of a series the rows (one per season) belong to. */
export function countOrderings(rows: readonly Row[]): number {
  return new Set(rows.map((row) => `${row.series_id}:${row.episode_group}`)).size;
}

export function noticeFromRow(row: Row): SeasonOrderingNotice {
  return {
    episodeGroup: String(row.episode_group) || null,
    ratings: Number(row.ratings),
    reviews: Number(row.reviews),
    tags: Number(row.tags),
  };
}
