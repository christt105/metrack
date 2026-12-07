import {
  pickSeasonsGroup,
  planSeasonRefresh,
  type SeasonRefreshPlan,
  type ProviderSeason,
  type Season,
  type Series,
} from '@metrack/domain';
import type { ImageStore } from '../images/ImageStore.js';
import { mapGroupSeasons } from '../providers/tmdb/mapGroupSeasons.js';
import { mapRegularSeasons } from '../providers/tmdb/mapRegularSeasons.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import type { TmdbTitleResponse } from '../providers/tmdb/TmdbTitleResponse.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';
import { emptySeason } from '../media/emptyEntities.js';
import { mapConcurrent } from '../titles/mapConcurrent.js';
import { loadSeasonsGroups } from './loadSeasonsGroups.js';

const COVER_DOWNLOADS = 4;

/**
 * Brings the stored seasons of a series in line with TMDB. Every ordering a user follows, and the regular seasons,
 * has its own rows (`season.episode_group`), each read against its own provider list: title, overview, first air
 * date and episode count follow the provider, a cover is filled in only when the season has none, and seasons
 * without a provider number are linked by the date of their first episode. The seasons the provider lists that
 * no stored row matches are created in that ordering, as when a series is added by hand, so a series that came
 * with only the seasons a library holds gets the rest. Only the orderings the user in scope holds rows in are
 * refreshed, and an ordering without any is not fetched, so a refresh costs one TMDB request per ordering the
 * user holds rows in. When the regular seasons have seasons TMDB does not know, the only
 * "Seasons" group that has them is returned as the series' suggestion; it moves nobody. Provider failures leave
 * the seasons as they were. A season written since it was read is left as it is and the refresh throws
 * `CatalogConflictError`. No row and no entry is ever deleted or moved to another ordering.
 */
export class SeasonRefresher {
  constructor(
    private readonly client: TmdbClient,
    private readonly seasons: SeasonRepository,
    private readonly images: ImageStore,
  ) {}

  /**
   * Refreshes every ordering the user in scope holds rows in and creates the seasons each one lacks, special
   * seasons excluded. Returns the episode group the regular seasons point to as a suggestion, or null.
   */
  async refresh(series: Series, details: TmdbTitleResponse): Promise<string | null> {
    const suggestion =
      series.tmdbEpisodeGroup === null ? await this.suggest(series, details) : null;
    for (const ordering of await this.seasons.listOrderingsInUse(series.id)) {
      const stored = await this.seasons.listByOrdering(series.id, ordering);
      if (stored.length === 0) continue;
      const provider =
        ordering === null
          ? mapRegularSeasons(details.seasons)
          : await this.attempt(async () =>
              mapGroupSeasons(await this.client.episodeGroup(ordering)),
            );
      if (!provider) continue;
      await this.syncOrdering(series, ordering, stored, provider);
    }
    return suggestion;
  }

  /** The seasons TMDB lists for the series in the given ordering, `null` meaning the regular seasons. */
  async providerSeasons(tmdbId: number, episodeGroup: string | null): Promise<ProviderSeason[]> {
    if (episodeGroup !== null) return mapGroupSeasons(await this.client.episodeGroup(episodeGroup));
    return mapRegularSeasons((await this.client.tv(tmdbId)).seasons);
  }

  /**
   * Makes sure the user in scope has a row and an entry for every season `provider` lists in the ordering: the
   * stored rows of that ordering follow the provider, and the ones missing are created in it, reusing the rows
   * other users already have there. Rows of other orderings are not read or written, and nothing is deleted.
   */
  async ensureOrdering(
    series: Series,
    episodeGroup: string | null,
    provider: readonly ProviderSeason[],
  ): Promise<void> {
    const stored = await this.seasons.listByOrdering(series.id, episodeGroup);
    await this.syncOrdering(series, episodeGroup, stored, provider);
  }

  private async syncOrdering(
    series: Series,
    episodeGroup: string | null,
    stored: readonly Season[],
    provider: readonly ProviderSeason[],
  ): Promise<void> {
    const plan = planSeasonRefresh(stored, provider);
    await this.applyUpdates(stored, plan.updates);
    const covers = new Map(
      await mapConcurrent(
        [...new Set(plan.unmatched.flatMap((s) => (s.posterUrl === null ? [] : [s.posterUrl])))],
        COVER_DOWNLOADS,
        async (url) => [url, await this.download(url)] as const,
      ),
    );
    const taken = new Set(stored.map((season) => season.number));
    for (const missing of plan.unmatched) {
      const number = taken.has(missing.number) ? Math.max(0, ...taken) + 1 : missing.number;
      taken.add(number);
      await this.seasons.create({
        ...emptySeason(),
        seriesId: series.id,
        episodeGroup,
        number,
        tmdbSeasonNumber: missing.number,
        title: missing.title,
        overview: missing.overview,
        firstAirDate: missing.firstAirDate,
        episodeCount: missing.episodeCount,
        cover: missing.posterUrl === null ? null : (covers.get(missing.posterUrl) ?? null),
      });
    }
  }

  private async suggest(series: Series, details: TmdbTitleResponse): Promise<string | null> {
    if (series.tmdbId === null) return null;
    const tmdbId = series.tmdbId;
    const stored = await this.seasons.listByOrdering(series.id, null);
    const provider = mapRegularSeasons(details.seasons);
    const seasonNumbers = details.seasons && new Set(details.seasons.map((s) => s.season_number));
    const candidates = stored.map((season) => {
      const link = season.tmdbSeasonNumber;
      return seasonNumbers && link !== null && !seasonNumbers.has(link)
        ? { ...season, tmdbSeasonNumber: null }
        : season;
    });
    const unknown = planSeasonRefresh(candidates, provider)
      .unlinked.map((s) => s.number)
      .filter((number) => !provider.some((p) => p.number === number));
    if (unknown.length === 0) return null;
    const groups = await this.attempt(() => loadSeasonsGroups(this.client, tmdbId));
    const chosen = pickSeasonsGroup(
      (groups ?? []).map((g) => ({
        id: g.id,
        seasonNumbers: mapGroupSeasons(g).map((s) => s.number),
      })),
      unknown,
    );
    return groups?.find((g) => g.id === chosen)?.id ?? null;
  }

  private async applyUpdates(
    stored: readonly Season[],
    updates: SeasonRefreshPlan['updates'],
  ): Promise<void> {
    for (const update of updates) {
      const patch: Record<string, unknown> = { ...update.fields };
      if (update.coverUrl !== null) {
        const cover = await this.download(update.coverUrl);
        if (cover !== null) patch.cover = cover;
      }
      if (Object.keys(patch).length === 0) continue;
      const expected = stored.find((season) => season.id === update.seasonId);
      await this.seasons.updateCatalog(update.seasonId, patch, expected ? { expected } : {});
    }
  }

  private async attempt<T>(load: () => Promise<T>): Promise<T | undefined> {
    try {
      return await load();
    } catch {
      return undefined;
    }
  }

  private async download(url: string): Promise<string | null> {
    try {
      return await this.images.reference(url);
    } catch {
      return null;
    }
  }
}
