import type { SeriesRepository } from './SeriesRepository.js';

/** The writes of a batch of release checks, held back and sent together by `flush`. */
export interface ReleaseWriteBuffer extends Pick<SeriesRepository, 'setNextEpisode'> {
  /** Stores when the title is due for its next check. */
  schedule(
    userId: number,
    subjectType: 'series' | 'movie',
    subjectId: number,
    nextCheckAt: string,
  ): Promise<void>;
  /** Sends every held write at once. Resolves without calls when there is none. */
  flush(): Promise<void>;
}
