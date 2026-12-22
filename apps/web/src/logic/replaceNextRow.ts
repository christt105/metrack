import { sortNextRows, type NextEpisodeRow } from '@metrack/domain';

/** The list with the row of `seriesId` taken out and, when `row` is given, put in its group at the place its dates give. */
export function replaceNextRow(
  rows: readonly NextEpisodeRow[],
  seriesId: number,
  row: NextEpisodeRow | null,
): NextEpisodeRow[] {
  const rest = rows.filter((existing) => existing.series.id !== seriesId);
  return row ? sortNextRows([row, ...rest]) : rest;
}
