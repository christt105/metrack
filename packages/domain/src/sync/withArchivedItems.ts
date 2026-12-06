import type { ArchivedLibrary } from './ArchivedLibrary.js';
import { keepWatchedArchivedPlays } from './keepWatchedArchivedPlays.js';
import { mergeArchivedLibrary } from './mergeArchivedLibrary.js';
import type { PlayRecord } from './PlayRecord.js';
import type { SyncInput } from './SyncInput.js';

type ArchiveInput = Pick<
  SyncInput,
  'movies' | 'series' | 'plays' | 'companionPlays' | 'state' | 'timeZone'
>;

function idsOf(library: Pick<SyncInput, 'movies' | 'series'>): Set<string> {
  const ids = new Set<string>();
  const add = (item: { jellyfinId: string; alternateIds?: readonly string[] }) => {
    ids.add(item.jellyfinId);
    for (const id of item.alternateIds ?? []) ids.add(id);
  };
  for (const movie of library.movies) add(movie);
  for (const series of library.series) {
    for (const season of series.seasons) season.episodes.forEach(add);
  }
  return ids;
}

/**
 * The input with the archived titles merged into the library (see `mergeArchivedLibrary`) and, of the playback of
 * the account and the companions, only the plays of those archived items that reach the watched threshold of the
 * archived runtime on their own (see `keepWatchedArchivedPlays`). An archived play below it is ignored entirely: it
 * neither dates an item marked as played nor stops a companion account from dating it. Playback of archived titles
 * left out of the library stays as it is, and is counted as unmatched.
 */
export function withArchivedItems<T extends ArchiveInput>(
  input: T,
  archived: ArchivedLibrary | undefined,
): T {
  if (!archived) return input;
  const live = idsOf(input);
  const library = mergeArchivedLibrary(input, archived, input.state);
  const used = idsOf(library);
  const runtimes = new Map<string, number | null>();
  const note = (item: { jellyfinId: string; runtimeSeconds: number | null }) => {
    if (used.has(item.jellyfinId) && !live.has(item.jellyfinId)) {
      runtimes.set(item.jellyfinId, item.runtimeSeconds);
    }
  };
  archived.movies.forEach(note);
  for (const series of archived.series) {
    for (const season of series.seasons) season.episodes.forEach(note);
  }
  const keep = (plays: readonly PlayRecord[]) =>
    keepWatchedArchivedPlays(plays, runtimes, input.timeZone);
  return {
    ...input,
    ...library,
    plays: keep(input.plays),
    ...(input.companionPlays ? { companionPlays: keep(input.companionPlays) } : {}),
  };
}
