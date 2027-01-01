import { HttpError } from '../http/HttpError.js';
import type { Logger } from '../notify/Logger.js';
import { emptyToNull, positiveMinutes } from '../providers/tmdb/mapTitle.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import type { TmdbTitleResponse } from '../providers/tmdb/TmdbTitleResponse.js';
import type { MissingTitleDetails } from '../storage/repositories/MissingTitleDetails.js';
import type { TitleDetailsRepository } from '../storage/repositories/TitleDetailsRepository.js';

/** The most titles one batch asks TMDB about, to stay well inside the budget of one invocation. */
export const TITLE_DETAILS_BATCH = 20;

/** TMDB's code for "no language", stored when it gives none so the title is not asked again. */
const NO_LANGUAGE = 'xx';

/**
 * Fills in the original language of catalog movies and series, and the running time of movies, stored before they
 * were kept, a small batch per call. A movie TMDB has no running time for is stored as 0 and a title it no longer
 * knows gets no language and no running time, so neither is asked again; any other failed request leaves the title
 * for the next batch and ends this one.
 */
export class TitleDetailsBackfill {
  constructor(
    private readonly titles: TitleDetailsRepository,
    private readonly tmdb: TmdbClient,
    private readonly logger: Logger,
  ) {}

  /** Runs one batch and answers how many titles it filled in. */
  async runBatch(limit = TITLE_DETAILS_BATCH): Promise<number> {
    const missing = await this.titles.listMissing(limit);
    let stored = 0;
    for (const title of missing) {
      try {
        const details = await this.details(title);
        await this.titles.set(title.type, title.id, {
          originalLanguage: emptyToNull(details?.original_language) ?? NO_LANGUAGE,
          ...(title.runtimeMissing ? { runtime: positiveMinutes(details?.runtime) ?? 0 } : {}),
        });
        stored += 1;
      } catch (error) {
        this.logger.error(
          `title details backfill stopped at ${title.type} ${title.id}: ${error instanceof Error ? error.message : String(error)}`,
        );
        break;
      }
    }
    return stored;
  }

  private async details(title: MissingTitleDetails): Promise<TmdbTitleResponse | null> {
    try {
      return await (title.type === 'movie'
        ? this.tmdb.movie(title.tmdbId)
        : this.tmdb.tv(title.tmdbId));
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return null;
      throw error;
    }
  }
}
