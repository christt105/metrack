import type { BookRepository } from '../storage/repositories/BookRepository.js';
import type { SteamLibraryRepository } from '../storage/repositories/SteamLibraryRepository.js';
import type { TimeEntryRepository } from '../storage/repositories/TimeEntryRepository.js';
import type { VideogameRepository } from '../storage/repositories/VideogameRepository.js';

/** What the time entry service reads and writes; every repository but `steamLibrary` answers for the user in scope. */
export interface TimeEntryServiceDeps {
  entries: TimeEntryRepository;
  videogames: VideogameRepository;
  books: BookRepository;
  steamLibrary: SteamLibraryRepository;
  now?: () => Date;
}
