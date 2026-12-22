import { SeriesWatchTracker } from '../seasons/SeriesWatchTracker.js';
import type { Repositories } from '../storage/repositories/Repositories.js';
import type { UserScope } from '../users/UserScope.js';
import { CommunityActivityBackfill } from './CommunityActivityBackfill.js';

export function createCommunityActivityBackfill(
  repositories: Repositories,
  scope: UserScope,
  now: () => Date = () => new Date(),
): CommunityActivityBackfill {
  return new CommunityActivityBackfill(
    repositories.users,
    repositories.community,
    new SeriesWatchTracker({
      seasons: repositories.seasons,
      catalog: repositories.seasonEpisodes,
      watches: repositories.episodeWatches,
    }),
    scope,
    now,
  );
}
