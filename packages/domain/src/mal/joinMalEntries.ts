import type { ImportedTracking } from '../import/ImportedTracking.js';
import type { MediaStatus } from '../MediaStatus.js';
import type { MalEntry } from './MalEntry.js';
import type { PlacedEntry } from './PlacedEntry.js';
import type { PlacedPart } from './PlacedPart.js';
import { ratingFromMal } from './ratingFromMal.js';

type Share = { entry: MalEntry; part: PlacedPart };

function trackingOf(shares: readonly Share[]): ImportedTracking {
  const started = shares.flatMap(({ entry, part }) => (part.first ? (entry.startedOn ?? []) : []));
  const finished = shares.flatMap(({ entry, part }) => (part.last ? (entry.finishedOn ?? []) : []));
  const statuses = shares.map(({ entry, part }): MediaStatus =>
    part.last ? entry.status : 'completed',
  );
  return {
    status: statuses.filter((status) => status !== 'planned').at(-1) ?? 'planned',
    startedOn: started.sort()[0] ?? null,
    finishedOn: finished.sort().at(-1) ?? null,
    rating: ratingFromMal(shares.map(({ entry }) => entry.score)),
  };
}

/**
 * What the entries of a series say of each TMDB season, by its number. Those that share a season are joined: the
 * status of the last one that was started, the earliest start, the latest finish and the mean of the scores. An
 * entry that covers several seasons gives all of them its score, its start to the first and its finish and status to
 * the last.
 */
export function joinMalEntries(placed: readonly PlacedEntry[]): Map<number, ImportedTracking> {
  const seasons = new Map<number, Share[]>();
  for (const { entry, parts } of placed) {
    for (const part of parts) {
      seasons.set(part.season, [...(seasons.get(part.season) ?? []), { entry, part }]);
    }
  }
  return new Map(
    [...seasons].map(([season, shares]) => [
      season,
      trackingOf(shares.sort((a, b) => a.part.offset - b.part.offset)),
    ]),
  );
}
