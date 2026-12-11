import type { Book, Language, Movie, Season, Series, Videogame } from '@metrack/domain';
import {
  buildLibrary,
  messagesFor,
  reviewLinkNames,
  type Library,
  type PublicKind,
} from '@metrack/site';
import type { PublicProfileRepository } from '../storage/repositories/PublicProfileRepository.js';
import type { UserScope } from '../users/UserScope.js';
import type { PublicSiteSources } from './PublicSiteSources.js';

const MAX_LINKED_NAMES = 90;

interface Target {
  review: string | null;
  pendingReview: boolean;
  movies?: Movie[];
  videogames?: Videogame[];
  books?: Book[];
  series?: Series[];
  seasons?: Season[];
}

async function targetOf(
  sources: PublicSiteSources,
  kind: PublicKind,
  id: number,
): Promise<Target | undefined> {
  switch (kind) {
    case 'movie': {
      const movie = await sources.movies.get(id);
      return movie && { review: movie.review, pendingReview: movie.pendingReview, movies: [movie] };
    }
    case 'videogame': {
      const game = await sources.videogames.get(id);
      if (!game) return undefined;
      const parent =
        game.parentId === null ? undefined : await sources.videogames.get(game.parentId);
      const relatives = parent ? [parent] : await sources.videogames.listDlcs(game.id);
      return {
        review: game.review,
        pendingReview: game.pendingReview,
        videogames: [game, ...relatives],
      };
    }
    case 'book': {
      const book = await sources.books.get(id);
      return book && { review: book.review, pendingReview: book.pendingReview, books: [book] };
    }
    case 'series': {
      const series = await sources.series.get(id);
      return series && { review: series.review, pendingReview: false, series: [series] };
    }
    case 'season': {
      const season = await sources.seasons.get(id);
      return (
        season && { review: season.review, pendingReview: season.pendingReview, seasons: [season] }
      );
    }
  }
}

function byId<T extends { id: number }>(...lists: T[][]): T[] {
  return [...new Map(lists.flat().map((item) => [item.id, item])).values()];
}

/**
 * The library of one item page: the item, what its page links to (the seasons of a series, the series
 * of a season, the base game of a DLC or the DLC of a game, the items its review links to by file name) and nothing else, so the page renders the same
 * as from the whole library without reading it. Null when the user has no such item or it is pending review.
 */
export async function loadItemLibrary(
  sources: PublicSiteSources,
  profiles: PublicProfileRepository,
  scope: UserScope,
  userId: number,
  handle: string,
  kind: PublicKind,
  id: number,
  language: Language,
): Promise<Library | null> {
  return scope.run(userId, async () => {
    const target = await targetOf(sources, kind, id);
    if (target === undefined || target.pendingReview) return null;
    const names = reviewLinkNames(target.review).slice(0, MAX_LINKED_NAMES);
    const linked = {
      movies: await sources.movies.findBySlugs(names),
      series: await sources.series.findBySlugs(names),
      seasons: await sources.seasons.findBySlugs(names),
      videogames: await sources.videogames.findBySlugs(names),
      books: await sources.books.findBySlugs(names),
    };
    const own = target.seasons?.[0];
    const seriesIds = [
      ...new Set([
        ...(target.series ?? []).map((series) => series.id),
        ...(own ? [own.seriesId] : []),
        ...linked.series.map((series) => series.id),
        ...linked.seasons.map((season) => season.seriesId),
      ]),
    ];
    const seasons: Season[][] = [];
    for (const seriesId of seriesIds) seasons.push(await sources.seasons.listBySeries(seriesId));
    if (own && !seasons.flat().some((season) => season.id === own.id)) return null;
    const page = await profiles.get(userId);
    return buildLibrary(
      {
        handle: handle.toLowerCase(),
        profile: {
          avatar: page.avatar,
          intro: page.intro,
          description: page.description,
          about: page.about,
          giscus: page.giscus,
        },
        movies: byId(target.movies ?? [], linked.movies),
        series: await sources.series.getMany(seriesIds),
        seasons: byId(...seasons),
        videogames: byId(target.videogames ?? [], linked.videogames),
        books: byId(target.books ?? [], linked.books),
        seasonEpisodes: [],
        episodeWatches: [],
        playtime: [],
        timeEntries: [],
      },
      messagesFor(language),
    );
  });
}
