import { planSeasonRefresh, type ProviderSeason, type Season, type Series } from '@metrack/domain';
import { emptySeason, emptySeries } from '../media/emptyEntities.js';
import { mapGroupSeasons } from '../providers/tmdb/mapGroupSeasons.js';
import { mapRegularSeasons } from '../providers/tmdb/mapRegularSeasons.js';
import {
  clean,
  emptyToNull,
  imageUrl,
  mapCast,
  mapGenres,
  seriesEpisodeRuntime,
} from '../providers/tmdb/mapTitle.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import type { MetadataStateRepository } from '../storage/repositories/MetadataStateRepository.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import { IMPORT_BUDGET } from './IMPORT_BUDGET.js';
import type { ImportedSeriesState } from './ImportedSeriesState.js';
import type { SubrequestBudget } from './SubrequestBudget.js';

/**
 * Makes sure the library has a series and the seasons an import writes to. A new series is added in its regular TMDB
 * seasons, all of them, with its images linked but not archived. The seasons the import needs are created last, so
 * a request that ran out of budget half way is told by one of them still missing and the next one goes on.
 */
export class ImportedSeriesStore {
  constructor(
    private readonly tmdb: TmdbClient,
    private readonly series: SeriesRepository,
    private readonly seasons: SeasonRepository,
    private readonly states: MetadataStateRepository,
    private readonly now: () => Date,
  ) {}

  async ensure(
    tmdbId: number,
    found: { series: Series; seasons: Season[] } | undefined,
    wanted: ReadonlySet<number>,
    budget: SubrequestBudget,
  ): Promise<ImportedSeriesState> {
    const { series, seasons, provider } = found
      ? { ...found, provider: await this.providerSeasons(found.series, tmdbId, budget) }
      : await this.create(tmdbId, budget);
    const missing = [...planSeasonRefresh(seasons, provider).unmatched].sort(
      (a, b) => Number(wanted.has(a.number)) - Number(wanted.has(b.number)) || a.number - b.number,
    );
    const taken = new Set(seasons.map((season) => season.number));
    const created: Season[] = [];
    for (const season of missing) {
      if (!budget.fits(IMPORT_BUDGET.createSeason)) break;
      budget.spend(IMPORT_BUDGET.createSeason);
      const number = taken.has(season.number) ? Math.max(0, ...taken) + 1 : season.number;
      taken.add(number);
      created.push(
        await this.seasons.create({
          ...emptySeason(),
          seriesId: series.id,
          episodeGroup: series.entryTmdbEpisodeGroup ?? null,
          number,
          tmdbSeasonNumber: season.number,
          title: season.title,
          overview: season.overview,
          firstAirDate: season.firstAirDate,
          episodeCount: season.episodeCount,
          cover: season.posterUrl,
        }),
      );
    }
    return {
      series,
      seasons: [...seasons, ...created],
      complete: created.length === missing.length,
    };
  }

  private async providerSeasons(
    series: Series,
    tmdbId: number,
    budget: SubrequestBudget,
  ): Promise<ProviderSeason[]> {
    budget.spend(IMPORT_BUDGET.readSeasons);
    const group = series.entryTmdbEpisodeGroup ?? null;
    return group === null
      ? mapRegularSeasons((await this.tmdb.tvReleases(tmdbId)).seasons)
      : mapGroupSeasons(await this.tmdb.episodeGroup(group));
  }

  private async create(
    tmdbId: number,
    budget: SubrequestBudget,
  ): Promise<{ series: Series; seasons: Season[]; provider: ProviderSeason[] }> {
    budget.spend(IMPORT_BUDGET.createSeries);
    const details = await this.tmdb.tv(tmdbId);
    let series = await this.series.create({
      ...emptySeries(),
      tmdbId,
      title: details.name ?? `TMDB ${tmdbId}`,
      originalTitle: emptyToNull(details.original_name),
      originalLanguage: emptyToNull(details.original_language),
      firstAirDate: emptyToNull(details.first_air_date),
      overview: clean(details.overview),
      episodeRuntime: seriesEpisodeRuntime(details.episode_run_time),
      genres: mapGenres(details),
      cast: mapCast(details),
      cover: imageUrl(details.poster_path),
      banner: imageUrl(details.backdrop_path),
    });
    if ((series.entryTmdbEpisodeGroup ?? null) !== null) {
      budget.spend(IMPORT_BUDGET.resetOrdering);
      series = await this.series.update(series.id, { entryTmdbEpisodeGroup: null });
    }
    await this.states.markFetched('series', series.id, this.now().toISOString());
    return { series, seasons: [], provider: mapRegularSeasons(details.seasons) };
  }
}
