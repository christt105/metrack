import { collectWatchDays } from './collectWatchDays.js';
import { makeDateOf } from './makeDateOf.js';
import type { PlayRecord } from './PlayRecord.js';
import type { SyncInput } from './SyncInput.js';

/**
 * The days each library item was watched on, from the playback in the input (see `collectWatchDays`). Playback of an
 * alternate version of an item (`alternateIds`) is attributed to the item itself, for the account and the companions.
 */
export function collectSyncWatchDays(
  input: Pick<SyncInput, 'movies' | 'series' | 'plays' | 'timeZone' | 'companionPlays' | 'now'>,
): ReturnType<typeof collectWatchDays> {
  const runtimes = new Map<string, number | null>();
  const played = new Set<string>();
  const markedAt = new Map<string, string>();
  const aliases = new Map<string, string>();
  const alias = (item: { jellyfinId: string; alternateIds?: readonly string[] }): void => {
    for (const id of item.alternateIds ?? []) aliases.set(id, item.jellyfinId);
  };
  for (const movie of input.movies) {
    alias(movie);
    runtimes.set(movie.jellyfinId, movie.runtimeSeconds);
    if (movie.played) played.add(movie.jellyfinId);
    if (movie.played && movie.playedAt) markedAt.set(movie.jellyfinId, movie.playedAt);
  }
  for (const series of input.series) {
    for (const season of series.seasons) {
      for (const episode of season.episodes) {
        alias(episode);
        runtimes.set(episode.jellyfinId, episode.runtimeSeconds);
        if (episode.played) played.add(episode.jellyfinId);
        if (episode.played && episode.playedAt) markedAt.set(episode.jellyfinId, episode.playedAt);
      }
    }
  }
  const primary = (plays: readonly PlayRecord[]): readonly PlayRecord[] =>
    aliases.size === 0
      ? plays
      : plays.map((play) => {
          const itemId = aliases.get(play.itemId);
          return itemId === undefined ? play : { ...play, itemId };
        });
  return collectWatchDays(
    primary(input.plays),
    runtimes,
    makeDateOf(input.timeZone),
    played,
    input.companionPlays && {
      companionPlays: primary(input.companionPlays),
      markedAt,
      now: input.now,
    },
  );
}
