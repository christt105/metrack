import type {
  BookRepository,
  EpisodeWatchRepository,
  MovieRepository,
  SeasonEpisodesRepository,
  SeasonRepository,
  SeriesRepository,
  VideogameRepository,
} from '../storage/repositories/index.js';
import type { SteamLibraryRepository } from '../storage/repositories/SteamLibraryRepository.js';
import type { TimeEntryRepository } from '../storage/repositories/TimeEntryRepository.js';

/** The repositories a public page is built from; they answer for the user in scope, except `steamLibrary`, which takes the user explicitly. */
export interface PublicSiteSources {
  movies: MovieRepository;
  series: SeriesRepository;
  seasons: SeasonRepository;
  videogames: VideogameRepository;
  books: BookRepository;
  seasonEpisodes: SeasonEpisodesRepository;
  episodeWatches: EpisodeWatchRepository;
  steamLibrary: SteamLibraryRepository;
  timeEntries: TimeEntryRepository;
}
