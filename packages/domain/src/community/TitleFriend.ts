import type { MediaStatus } from '../MediaStatus.js';
import type { CommunityPerson } from './CommunityPerson.js';
import type { SeriesProgress } from './SeriesProgress.js';

/** Someone the caller follows who has a title: `progress` for a series or season, `status` and `rating` otherwise. */
export interface TitleFriend {
  person: Pick<CommunityPerson, 'id' | 'name' | 'handle' | 'avatar'>;
  progress: SeriesProgress | null;
  status: MediaStatus | null;
  rating: number | null;
}
