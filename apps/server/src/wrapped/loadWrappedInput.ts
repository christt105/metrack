import type { WrappedInput } from '@metrack/domain';
import type { UserScope } from '../users/UserScope.js';
import type { WrappedSources } from './WrappedSources.js';

/** Reads one user's whole library, as that user, for the yearly summary. */
export function loadWrappedInput(
  sources: WrappedSources,
  scope: UserScope,
  userId: number,
): Promise<WrappedInput> {
  return scope.run(userId, async () => ({
    movies: await sources.movies.list(),
    series: await sources.series.list(),
    seasons: await sources.seasons.list(),
    videogames: await sources.videogames.list(),
    books: await sources.books.list(),
    seasonEpisodes: await sources.seasonEpisodes.listForUser(userId),
    episodeWatches: (await sources.episodeWatches.list()).map(({ seriesId, watched, skipped }) => ({
      seriesId,
      watched,
      skipped,
    })),
    playtime: (await sources.steamLibrary.snapshots(userId)).map(
      ({ videogameId, month, minutes }) => ({ videogameId, month, minutes }),
    ),
  }));
}
