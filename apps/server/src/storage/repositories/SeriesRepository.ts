import type { NextMarks } from './NextMarks.js';
import type { Series } from '@metrack/domain';
import type { MediaEntityRepository } from './MediaEntityRepository.js';

export interface SeriesRepository extends MediaEntityRepository<Series> {
  findByTmdbId(tmdbId: number): Promise<Series | undefined>;
  /** The entities of the library holding any of these TMDB ids, in one query. */
  findByTmdbIds(tmdbIds: readonly number[]): Promise<Series[]>;
  findByTvdbId(tvdbId: number): Promise<Series | undefined>;
  listFollowed(): Promise<Series[]>;
  /** When the user in scope took each series off the next-episode list and pinned it, by series id; series with neither are absent. */
  listNextMarks(): Promise<Map<number, NextMarks>>;
  /** Stores when the user in scope took the series off the next-episode list, or clears it with null. False when the user has no entry for it. */
  setNextHidden(seriesId: number, at: string | null): Promise<boolean>;
  /** Stores when the user in scope pinned the series to the top of the next-episode list, or clears it with null; pinning also clears the time it was taken off. False when the user has no entry for it. */
  setNextPinned(seriesId: number, at: string | null): Promise<boolean>;
}
