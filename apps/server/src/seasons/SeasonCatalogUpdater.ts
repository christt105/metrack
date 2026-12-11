import type { Season, SeasonEpisodes, Series } from '@metrack/domain';
import { CatalogConflictError } from '../storage/CatalogConflictError.js';
import { PremiereReopener } from './PremiereReopener.js';
import type { SeasonCatalogUpdate } from './SeasonCatalogUpdate.js';
import type { SeasonCatalogUpdaterDeps } from './SeasonCatalogUpdaterDeps.js';

/**
 * Fetches a season's shared episode catalog again and stores it the one way both opening a season and the background
 * refresh do: the catalog together with every user's watches of the season that move to its TMDB ids (see
 * `CatalogWatchRekeyer`) in one atomic write, then, when a complete catalog replaced a complete one, the completed
 * entries of every user that now owe an aired episode go back to in progress (`PremiereReopener`), and a complete
 * catalog sets the season's episode count with a compare-and-set. Runs as a user who has the season, since the season
 * row is read and written through the scoped repository.
 */
export class SeasonCatalogUpdater {
  private readonly premieres: PremiereReopener;

  constructor(private readonly deps: SeasonCatalogUpdaterDeps) {
    this.premieres = new PremiereReopener(deps.seasons, deps.now);
  }

  /**
   * Resolves to nothing, storing nothing, when TMDB cannot answer. `providerEpisodeCount`, when the caller knows how
   * many episodes TMDB lists now, replaces the stored count as the number of episodes to read when the season has
   * to be read in chunks.
   */
  async refetch(
    season: Season,
    series: Pick<Series, 'tmdbId'>,
    stored: SeasonEpisodes | undefined,
    providerEpisodeCount: number | null = null,
  ): Promise<SeasonCatalogUpdate | undefined> {
    const fetched = await this.deps.fetcher.fetch(
      providerEpisodeCount === null ? season : { ...season, episodeCount: providerEpisodeCount },
      series,
      stored,
    );
    if (!fetched) return undefined;
    const rekeyed = await this.deps.rekeyer.rekey(
      {
        seriesId: season.seriesId,
        number: season.number,
        episodeGroup: season.episodeGroup ?? null,
      },
      fetched.episodes,
    );
    await this.deps.store.store(fetched, rekeyed);
    let changed = false;
    const whole = fetched.complete && fetched.refill === undefined;
    if (stored?.complete && whole) {
      if ((await this.premieres.reopen(season, stored, fetched.episodes)) > 0) changed = true;
    }
    if (
      whole &&
      season.episodeCount !== fetched.episodes.length &&
      (await this.storeEpisodeCount(season, fetched.episodes.length))
    ) {
      changed = true;
    }
    return { catalog: fetched, changed };
  }

  /**
   * Gives the shared season row the episode count of its complete catalog. When the row changed since it was read,
   * it is read again and the write is tried once more; a second conflict leaves the count for the next fetch of the
   * catalog. Returns whether the count was written.
   */
  private async storeEpisodeCount(read: Season, count: number): Promise<boolean> {
    let season: Season | undefined = read;
    for (let attempt = 0; attempt < 2 && season && season.episodeCount !== count; attempt += 1) {
      try {
        await this.deps.seasons.updateCatalog(
          season.id,
          { episodeCount: count },
          { expected: season },
        );
        return true;
      } catch (error) {
        if (!(error instanceof CatalogConflictError)) throw error;
        season = await this.deps.seasons.get(read.id);
      }
    }
    return false;
  }
}
