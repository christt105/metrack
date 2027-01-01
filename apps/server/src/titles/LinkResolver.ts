import {
  COLLECTION_OF_MEDIA_TYPE,
  letterboxdSearch,
  parseShareLink,
  type ResolveLinkResponse,
  type SearchableType,
  type ShareLink,
  type TitlePreview,
} from '@metrack/domain';
import { ApiError } from '../api/ApiError.js';
import { clean, emptyToNull } from '../providers/tmdb/mapTitle.js';
import { igdbImageUrl } from '../providers/igdb/igdbImageUrl.js';
import type { IgdbGame } from '../providers/igdb/IgdbGame.js';
import { openLibraryCoverUrl } from '../providers/openlibrary/openLibraryCoverUrl.js';
import type { TmdbTitleResponse } from '../providers/tmdb/TmdbTitleResponse.js';
import type { LinkResolverDeps } from './LinkResolverDeps.js';
import { tmdbMovieResult } from './tmdbMovieResult.js';
import { tmdbSeriesResult } from './tmdbSeriesResult.js';

/**
 * Turns a shared link into a title or a search with at most one provider request, and none for a title the
 * user already has when the link carries the provider's own id. The shared address itself is never fetched.
 */
export class LinkResolver {
  constructor(private readonly deps: LinkResolverDeps) {}

  async resolve(text: string): Promise<ResolveLinkResponse> {
    const link = parseShareLink(text);
    if (!link) throw new ApiError(422, 'unrecognized_link', 'That link is not one metrack knows');
    switch (link.provider) {
      case 'tmdb':
        return this.tmdbTitle(link.type === 'series' ? 'series' : 'movie', link.id);
      case 'imdb':
        return this.imdbTitle(link);
      case 'steam':
        return this.steamGame(link);
      case 'igdb':
        return this.igdbGame(link);
      case 'openlibrary':
        return this.book(link);
      case 'letterboxd':
        return {
          search: {
            type: 'movie',
            ...letterboxdSearch(link.id, (this.deps.now ?? (() => new Date()))().getUTCFullYear()),
          },
        };
    }
  }

  private async tmdbTitle(type: 'movie' | 'series', id: string): Promise<ResolveLinkResponse> {
    const held = await this.heldByTmdbId(type, Number(id));
    if (held !== undefined) return found(type, id, held, null);
    const tmdb = this.require(this.deps.tmdb, type);
    const details = type === 'movie' ? await tmdb.movie(Number(id)) : await tmdb.tv(Number(id));
    return found(type, id, undefined, tmdbPreviewOf(type, details));
  }

  private async imdbTitle(link: ShareLink): Promise<ResolveLinkResponse> {
    const response = await this.require(this.deps.tmdb, 'movie').find(link.id, 'imdb_id');
    const movie = response.movie_results?.[0];
    const show = response.tv_results[0];
    const match = movie ?? show;
    if (!match) throw missing('TMDB has no movie or series with that IMDb id');
    const type = movie ? 'movie' : 'series';
    const held = await this.heldByTmdbId(type, match.id);
    return found(
      type,
      String(match.id),
      held,
      held === undefined ? tmdbPreviewOf(type, match) : null,
    );
  }

  private async steamGame(link: ShareLink): Promise<ResolveLinkResponse> {
    const held = await this.deps.videogames.findBySteamAppId(link.id);
    if (held) return found('videogame', String(held.igdbId ?? link.id), held.id, null);
    const game = await this.require(this.deps.igdb, 'videogame').gameBySteamApp(link.id);
    return this.igdbMatch(game);
  }

  private async igdbGame(link: ShareLink): Promise<ResolveLinkResponse> {
    return this.igdbMatch(await this.require(this.deps.igdb, 'videogame').gameBySlug(link.id));
  }

  private async igdbMatch(game: IgdbGame | null): Promise<ResolveLinkResponse> {
    if (!game) throw missing('IGDB has no game for that link');
    const held = (await this.deps.videogames.findByIgdbId(game.id))?.id;
    return found(
      'videogame',
      String(game.id),
      held,
      held === undefined
        ? {
            title: game.name ?? '',
            originalTitle: null,
            year: game.first_release_date
              ? new Date(game.first_release_date * 1000).getUTCFullYear()
              : null,
            overview: clean(game.summary),
            posterUrl: igdbImageUrl(game.cover?.url, 'cover_big'),
          }
        : null,
    );
  }

  private async book(link: ShareLink): Promise<ResolveLinkResponse> {
    const held = (await this.deps.books.findByOpenLibraryId(link.id))?.id;
    if (held !== undefined) return found('book', link.id, held, null);
    const work = await this.require(this.deps.openLibrary, 'book').work(link.id);
    if (!work) throw missing('Open Library has no work with that id');
    const edition = work.editions?.docs?.[0];
    const authors = work.author_name ?? [];
    return found('book', link.id, undefined, {
      title: emptyToNull(edition?.title) ?? emptyToNull(work.title) ?? link.id,
      originalTitle: null,
      year: work.first_publish_year ?? null,
      overview: authors.length > 0 ? authors.join(', ') : null,
      posterUrl: openLibraryCoverUrl(edition?.cover_i ?? work.cover_i, 'M'),
    });
  }

  private async heldByTmdbId(type: 'movie' | 'series', id: number): Promise<number | undefined> {
    const repository = type === 'movie' ? this.deps.movies : this.deps.series;
    return (await repository.findByTmdbId(id))?.id;
  }

  private require<T>(client: T | undefined, type: SearchableType): T {
    if (!client) {
      throw ApiError.notImplemented(
        'provider_not_configured',
        `No provider is configured for ${type}`,
      );
    }
    return client;
  }
}

function found(
  type: SearchableType,
  externalId: string,
  held: number | undefined,
  preview: TitlePreview | null,
): ResolveLinkResponse {
  const inLibrary =
    held === undefined ? null : { collection: COLLECTION_OF_MEDIA_TYPE[type], id: held };
  return { type, externalId, inLibrary, preview };
}

function missing(message: string): ApiError {
  return new ApiError(404, 'provider_not_found', message);
}

function tmdbPreviewOf(type: 'movie' | 'series', details: TmdbTitleResponse): TitlePreview {
  const { title, originalTitle, year, overview, posterUrl } =
    type === 'movie' ? tmdbMovieResult(details, null) : tmdbSeriesResult(details, null);
  return { title, originalTitle, year, overview, posterUrl };
}
