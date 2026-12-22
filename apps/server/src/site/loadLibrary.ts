import type { Language, PublicPage } from '@metrack/domain';
import { buildLibrary, messagesFor, type Library } from '@metrack/site';
import type { UserScope } from '../users/UserScope.js';
import type { PublicSiteSources } from './PublicSiteSources.js';

/** Reads one user's data, as that user, and keeps what a public page may show. */
export function loadLibrary(
  sources: PublicSiteSources,
  scope: UserScope,
  userId: number,
  handle: string,
  page: PublicPage,
  language: Language,
  withTimeStats = true,
): Promise<Library> {
  return scope.run(userId, async () =>
    buildLibrary(
      {
        handle,
        profile: {
          avatar: page.avatar,
          intro: page.intro,
          description: page.description,
          about: page.about,
          giscus: page.giscus,
        },
        movies: await sources.movies.list(),
        series: await sources.series.list(),
        seasons: await sources.seasons.list(),
        videogames: await sources.videogames.list(),
        books: await sources.books.list(),
        seasonEpisodes: withTimeStats ? await sources.seasonEpisodes.listForUser(userId) : [],
        episodeWatches: (withTimeStats ? await sources.episodeWatches.list() : []).map(
          ({ seriesId, watched, skipped }) => ({ seriesId, watched, skipped }),
        ),
        playtime: (withTimeStats ? await sources.steamLibrary.snapshots(userId) : []).map(
          ({ videogameId, month, minutes }) => ({ videogameId, month, minutes }),
        ),
        timeEntries: withTimeStats ? await sources.timeEntries.list() : [],
      },
      messagesFor(language),
    ),
  );
}
