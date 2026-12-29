import {
  acceptsImportedViewing,
  type ImportedMovieItem,
  type ImportOutcome,
} from '@metrack/domain';
import { emptyMovie } from '../media/emptyEntities.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import { TmdbMovieSource } from '../providers/tmdb/TmdbMovieSource.js';
import type { MetadataStateRepository } from '../storage/repositories/MetadataStateRepository.js';
import type { MovieRepository } from '../storage/repositories/MovieRepository.js';
import { IMPORT_BUDGET } from './IMPORT_BUDGET.js';
import type { SubrequestBudget } from './SubrequestBudget.js';

/**
 * Records an imported viewing of a movie. A movie the library lacks is added completed on that day, with its images
 * linked but not archived; one that is only planned is completed, and any other stays as it is. Nothing goes to the
 * community feed or to the pending reviews.
 */
export class MovieWatchImporter {
  private readonly source: TmdbMovieSource;

  constructor(
    tmdb: TmdbClient,
    private readonly movies: MovieRepository,
    private readonly states: MetadataStateRepository,
    private readonly now: () => Date,
  ) {
    this.source = new TmdbMovieSource(tmdb);
  }

  async import(item: ImportedMovieItem, budget: SubrequestBudget): Promise<ImportOutcome> {
    const { key, tmdbId, watchedOn } = item;
    if (!budget.fits(IMPORT_BUDGET.movie)) {
      return { key, result: 'deferred', added: 0, rejected: 0 };
    }
    budget.spend(IMPORT_BUDGET.movie);
    const tracking = {
      status: 'completed' as const,
      startedAt: watchedOn,
      finishedAt: watchedOn,
    };
    const stored = await this.movies.findByTmdbId(tmdbId);
    if (stored && !acceptsImportedViewing(stored)) {
      return { key, result: 'skipped', added: 0, rejected: 0 };
    }
    if (stored) {
      await this.movies.update(stored.id, tracking);
    } else {
      const { fields, coverUrl, bannerUrl } = await this.source.fetch({
        ...emptyMovie(),
        id: 0,
        tmdbId,
        title: `TMDB ${tmdbId}`,
      });
      const movie = await this.movies.create({
        ...emptyMovie(),
        ...fields,
        tmdbId,
        cover: coverUrl ?? null,
        banner: bannerUrl ?? null,
        ...tracking,
      });
      await this.states.markFetched('movie', movie.id, this.now().toISOString());
    }
    return { key, result: 'imported', added: 1, rejected: 0 };
  }
}
