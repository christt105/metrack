import type { RelatedKind } from '@metrack/domain';
import { findEntry } from './findEntry.js';
import type { Library } from './Library.js';
import type { PublicEntry } from './PublicEntry.js';

/** The entries an item page links to: the seasons of a series, the series of a season, the base game of a DLC or the DLC of a game. */
export function relatedEntries(
  library: Library,
  entry: PublicEntry,
): { kind: RelatedKind; entries: PublicEntry[] } | null {
  if (entry.kind === 'series') {
    return some(
      'seasons',
      library.seasons.filter((season) => season.seriesId === entry.id),
    );
  }
  if (entry.kind === 'videogame') {
    const parent =
      entry.parentId === null ? undefined : findEntry(library, 'videogame', entry.parentId);
    if (parent) return some('baseGame', [parent]);
    const dlcs = library.videogames
      .filter((game) => game.parentId === entry.id)
      .sort(
        (a, b) => (a.releaseDate ?? '9999').localeCompare(b.releaseDate ?? '9999') || a.id - b.id,
      );
    return some('dlcs', dlcs);
  }
  if (entry.kind === 'season' && entry.seriesId !== null) {
    const series = findEntry(library, 'series', entry.seriesId);
    return some('series', series ? [series] : []);
  }
  return null;
}

function some(
  kind: RelatedKind,
  entries: PublicEntry[],
): { kind: RelatedKind; entries: PublicEntry[] } | null {
  return entries.length === 0 ? null : { kind, entries };
}
