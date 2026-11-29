import type { Season } from '../Season.js';
import type { Series } from '../Series.js';
import type { UnmatchedEpisode } from '../sync/UnmatchedEpisode.js';
import type { MediaDetail } from './MediaDetail.js';
import type { SeasonOrderingNotice } from './SeasonOrderingNotice.js';

export type SeriesDetail = MediaDetail<Series> & {
  seasons: Season[];
  /** The watched library episodes the last sync could not record, for the signed-in user. */
  unmatched: UnmatchedEpisode[];
  /** What the user wrote in the seasons of the orderings of the series they do not follow, one entry per ordering that holds something. */
  otherOrderings: SeasonOrderingNotice[];
};
