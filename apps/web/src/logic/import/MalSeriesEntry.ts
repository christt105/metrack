import type { AnimePlace, MalEntry } from '@metrack/domain';

/** An entry of a MyAnimeList export and where it starts on TMDB. */
export interface MalSeriesEntry {
  entry: MalEntry;
  place: AnimePlace;
}
