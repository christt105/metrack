import type { TitleFriend } from '@metrack/domain';
import type { SeriesTracking } from './SeriesTracking.js';

export interface FriendSeries extends SeriesTracking {
  person: TitleFriend['person'];
}
