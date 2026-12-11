import type {
  BookRepository,
  EpisodeWatchRepository,
  MovieRepository,
  SeasonRepository,
  SeriesRepository,
  TimeEntryRepository,
  VideogameRepository,
} from '../storage/repositories/index.js';

export interface MediaKindSources {
  movies: MovieRepository;
  series: SeriesRepository;
  seasons: SeasonRepository;
  episodeWatches: EpisodeWatchRepository;
  videogames: VideogameRepository;
  books: BookRepository;
  /** Their time entries: a game or book that has some takes its time from them, not from a typed total. */
  timeEntries: TimeEntryRepository;
}
