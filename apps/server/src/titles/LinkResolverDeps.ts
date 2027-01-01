import type { IgdbClient } from '../providers/igdb/IgdbClient.js';
import type { OpenLibraryClient } from '../providers/openlibrary/OpenLibraryClient.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import type { BookRepository } from '../storage/repositories/BookRepository.js';
import type { MovieRepository } from '../storage/repositories/MovieRepository.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import type { VideogameRepository } from '../storage/repositories/VideogameRepository.js';

export interface LinkResolverDeps {
  movies: MovieRepository;
  series: SeriesRepository;
  videogames: VideogameRepository;
  books: BookRepository;
  tmdb?: TmdbClient;
  igdb?: IgdbClient;
  openLibrary?: OpenLibraryClient;
  now?: () => Date;
}
