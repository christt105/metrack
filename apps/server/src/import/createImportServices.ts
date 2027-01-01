import type { FetchFn } from '../http/FetchFn.js';
import type { ImageStore } from '../images/ImageStore.js';
import type { Logger } from '../notify/Logger.js';
import { OpenLibraryClient } from '../providers/openlibrary/OpenLibraryClient.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import { TvmazeClient } from '../providers/tvmaze/TvmazeClient.js';
import { CatalogWatchRekeyer } from '../seasons/CatalogWatchRekeyer.js';
import { SeasonCatalogFetcher } from '../seasons/SeasonCatalogFetcher.js';
import { SeasonCatalogUpdater } from '../seasons/SeasonCatalogUpdater.js';
import type { Repositories } from '../storage/repositories/Repositories.js';
import { OpenLibraryBookProvider } from '../titles/OpenLibraryBookProvider.js';
import { ImportArtworkService } from './ImportArtworkService.js';
import { bookShelf } from './bookShelf.js';
import { gameShelf } from './gameShelf.js';
import type { ImportGameProviders } from './ImportGameProviders.js';
import { ImportWorkMatcher } from './ImportWorkMatcher.js';
import { WorkImporter } from './WorkImporter.js';
import { ImportCatalogReader } from './ImportCatalogReader.js';
import { ImportedSeriesStore } from './ImportedSeriesStore.js';
import { ImportService } from './ImportService.js';
import type { ImportServices } from './ImportServices.js';
import { ImportTitleMatcher } from './ImportTitleMatcher.js';
import { MovieWatchImporter } from './MovieWatchImporter.js';
import { SeriesWatchImporter } from './SeriesWatchImporter.js';

export function createImportServices(
  tmdb: TmdbClient,
  fetchFn: FetchFn,
  repositories: Pick<
    Repositories,
    | 'movies'
    | 'series'
    | 'seasons'
    | 'seasonEpisodes'
    | 'seasonCatalogBackfill'
    | 'episodeWatches'
    | 'metadataStates'
    | 'books'
    | 'videogames'
  >,
  works: {
    images: ImageStore;
    openLibraryLanguage: string;
    games: ImportGameProviders | undefined;
  },
  logger: Logger,
  now: () => Date = () => new Date(),
): ImportServices {
  const { movies, series, seasons, episodeWatches, metadataStates, seasonCatalogBackfill } =
    repositories;
  const tvmaze = new TvmazeClient(fetchFn);
  const { books, videogames } = repositories;
  const { images, games } = works;
  const openLibrary = new OpenLibraryClient(fetchFn, works.openLibraryLanguage);
  const shelves = {
    book: bookShelf(books, new OpenLibraryBookProvider(openLibrary, books, images)),
    ...(games ? { game: gameShelf(videogames, games.adder) } : {}),
  };
  return {
    works: new ImportWorkMatcher(videogames, books, openLibrary, games?.client, logger),
    artwork: new ImportArtworkService(books, images, games?.artwork, logger),
    matcher: new ImportTitleMatcher(tmdb, tvmaze, movies),
    catalog: new ImportCatalogReader(tmdb, tvmaze, series, seasons, episodeWatches),
    importer: new ImportService(
      new MovieWatchImporter(tmdb, movies, metadataStates, now),
      new SeriesWatchImporter(
        new ImportedSeriesStore(tmdb, series, seasons, metadataStates, now),
        series,
        seasons,
        repositories.seasonEpisodes,
        new SeasonCatalogUpdater({
          fetcher: new SeasonCatalogFetcher(tmdb, now),
          store: seasonCatalogBackfill,
          rekeyer: new CatalogWatchRekeyer(seasonCatalogBackfill, episodeWatches),
          seasons,
          now,
        }),
        episodeWatches,
        now,
      ),
      new WorkImporter(shelves),
      logger,
    ),
  };
}
