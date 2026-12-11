import type { WrappedInput } from '@metrack/domain';
import type { PublicSiteSources } from '../site/PublicSiteSources.js';
import type { UserScope } from '../users/UserScope.js';

/** Reads one user's whole library, as that user, for the yearly summary. */
export function loadWrappedInput(
  sources: PublicSiteSources,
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
    timeEntries: await sources.timeEntries.list(),
  }));
}
