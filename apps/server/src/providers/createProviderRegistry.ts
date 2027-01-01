import { MetrackImageProvider } from '../artwork/MetrackImageProvider.js';
import type { ImageProvider } from '../artwork/ImageProvider.js';
import type { AvatarProvider } from '../avatars/AvatarProvider.js';
import { TvdbAvatarProvider } from '../avatars/TvdbAvatarProvider.js';
import { HardcoverImageProvider } from '../artwork/HardcoverImageProvider.js';
import { OpenLibraryImageProvider } from '../artwork/OpenLibraryImageProvider.js';
import { SteamImageProvider } from '../artwork/SteamImageProvider.js';
import { TmdbImageProvider } from '../artwork/TmdbImageProvider.js';
import { TvdbImageProvider } from '../artwork/TvdbImageProvider.js';
import type { Config } from '../config/Config.js';
import type { FetchFn } from '../http/FetchFn.js';
import type { ImageStore } from '../images/ImageStore.js';
import { MetadataCache } from '../metadata/MetadataCache.js';
import { SeasonRefresher } from '../seasons/SeasonRefresher.js';
import { registerTmdbMetadata } from '../metadata/registerTmdbMetadata.js';
import type { Repositories } from '../storage/repositories/index.js';
import { OpenLibraryBookProvider } from '../titles/OpenLibraryBookProvider.js';
import type { TitleProvider } from '../titles/TitleProvider.js';
import { TitleProviders } from '../titles/TitleProviders.js';
import { LinkResolver } from '../titles/LinkResolver.js';
import { TmdbMultiSearch } from '../titles/TmdbMultiSearch.js';
import { TmdbMovieProvider } from '../titles/TmdbMovieProvider.js';
import { TmdbSeriesProvider } from '../titles/TmdbSeriesProvider.js';
import { HardcoverClient } from './hardcover/HardcoverClient.js';
import { OpenLibraryClient } from './openlibrary/OpenLibraryClient.js';
import { fakeTmdbFetch } from './fakeTmdbFetch.js';
import type { IgdbClient } from './igdb/IgdbClient.js';
import { TmdbClient } from './tmdb/TmdbClient.js';
import { TvdbClient } from './tvdb/TvdbClient.js';

export function createProviderRegistry(
  config: Pick<
    Config,
    'tmdbApiKey' | 'tmdbLanguage' | 'openLibraryLanguage' | 'tvdb' | 'hardcover'
  >,
  fetchFn: FetchFn,
  repositories: Pick<
    Repositories,
    'movies' | 'series' | 'seasons' | 'seasonEpisodes' | 'books' | 'videogames' | 'metadataStates'
  >,
  imageStore: ImageStore,
  gameProviders: {
    title?: TitleProvider;
    images?: readonly ImageProvider[];
    avatars?: readonly AvatarProvider[];
    igdb?: IgdbClient;
  },
  fakeProvider?: TitleProvider,
) {
  const { movies, series, seasons, books, videogames, metadataStates } = repositories;
  const library = { movies, series, books, videogames };
  const metadataCache = new MetadataCache(metadataStates, imageStore);
  const titleProviders = new TitleProviders();
  const imageProviders: ImageProvider[] = [];
  const avatarProviders: AvatarProvider[] = [];

  if (fakeProvider) {
    titleProviders.register(fakeProvider);
    const tmdb = new TmdbClient(fakeTmdbFetch, { apiKey: 'fake', language: 'es-ES' });
    imageProviders.push(new MetrackImageProvider(imageStore));
    const linkResolver = new LinkResolver({ ...library, tmdb });
    return { metadataCache, titleProviders, imageProviders, avatarProviders, tmdb, linkResolver };
  }

  const tmdb = config.tmdbApiKey
    ? new TmdbClient(fetchFn, { apiKey: config.tmdbApiKey, language: config.tmdbLanguage })
    : undefined;
  if (tmdb) {
    registerTmdbMetadata(metadataCache, tmdb, repositories, imageStore);
    titleProviders.register(new TmdbMovieProvider(tmdb, movies, metadataCache));
    titleProviders.register(
      new TmdbSeriesProvider(
        tmdb,
        series,
        new SeasonRefresher(tmdb, seasons, imageStore),
        metadataCache,
      ),
    );
    titleProviders.registerMulti(new TmdbMultiSearch(tmdb, movies, series));
    imageProviders.push(new TmdbImageProvider(tmdb));
  }

  if (config.tvdb) {
    const tvdb = new TvdbClient(fetchFn, config.tvdb);
    imageProviders.push(new TvdbImageProvider(tvdb));
    avatarProviders.push(new TvdbAvatarProvider(tvdb, series));
  }

  imageProviders.push(new SteamImageProvider());
  imageProviders.push(...(gameProviders.images ?? []));
  avatarProviders.push(...(gameProviders.avatars ?? []));
  if (gameProviders.title) titleProviders.register(gameProviders.title);

  const openLibrary = new OpenLibraryClient(fetchFn, config.openLibraryLanguage);
  titleProviders.register(new OpenLibraryBookProvider(openLibrary, books, imageStore));
  imageProviders.push(new OpenLibraryImageProvider(openLibrary));
  if (config.hardcover) {
    imageProviders.push(
      new HardcoverImageProvider(
        new HardcoverClient(fetchFn, config.hardcover),
        config.openLibraryLanguage,
      ),
    );
  }
  imageProviders.push(new MetrackImageProvider(imageStore));
  const linkResolver = new LinkResolver({
    ...library,
    tmdb,
    igdb: gameProviders.igdb,
    openLibrary,
  });

  return { metadataCache, titleProviders, imageProviders, avatarProviders, tmdb, linkResolver };
}
