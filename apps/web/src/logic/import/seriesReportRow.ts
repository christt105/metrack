import type { SeriesImportPreview } from '@metrack/domain';
import type { ImportReportRow } from './ImportReportRow';

/** The report row of a series, from what importing it would do. */
export function seriesReportRow(
  title: { key: string; title: string; year: number | null; tmdbId: number },
  preview: SeriesImportPreview,
): ImportReportRow {
  const days = preview.watches
    .flatMap(({ episodes, tracking }) => [
      ...episodes.flatMap((episode) => episode.watchedOn ?? []),
      ...[tracking?.startedOn ?? [], tracking?.finishedOn ?? []].flat(),
    ])
    .sort();
  return {
    key: title.key,
    title: title.title,
    year: title.year,
    seasons: preview.seasons,
    added: preview.added,
    known: preview.known,
    from: days[0] ?? null,
    to: days.at(-1) ?? null,
    item: { kind: 'series', key: title.key, tmdbId: title.tmdbId, seasons: preview.watches },
  };
}
