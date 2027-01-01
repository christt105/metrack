import type { ImportArtworkService } from './ImportArtworkService.js';
import type { ImportCatalogReader } from './ImportCatalogReader.js';
import type { ImportService } from './ImportService.js';
import type { ImportTitleMatcher } from './ImportTitleMatcher.js';
import type { ImportWorkMatcher } from './ImportWorkMatcher.js';

/** What importing a history from another service needs; only there when a TMDB client is configured. */
export interface ImportServices {
  matcher: ImportTitleMatcher;
  catalog: ImportCatalogReader;
  importer: ImportService;
  works: ImportWorkMatcher;
  artwork: ImportArtworkService;
}
