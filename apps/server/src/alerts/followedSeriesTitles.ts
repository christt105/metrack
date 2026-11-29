import type { Series } from '@metrack/domain';
import type { FollowedTitle } from './FollowedTitle.js';

/** The followed series as the watcher sees them, each with the ordering the user in scope follows. */
export function followedSeriesTitles(series: readonly Series[]): FollowedTitle[] {
  return series.map((s) => ({
    id: s.id,
    tmdbId: s.tmdbId,
    title: s.title,
    tmdbEpisodeGroup: s.entryTmdbEpisodeGroup ?? null,
  }));
}
