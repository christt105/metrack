import { pickSeasonsGroup, type EpisodeGroupOptions, type Series } from '@metrack/domain';
import { ApiError } from '../api/ApiError.js';
import { mapGroupSeasons } from '../providers/tmdb/mapGroupSeasons.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import { loadSeasonsGroups } from './loadSeasonsGroups.js';
import type { SeasonEpisodesService } from './SeasonEpisodesService.js';
import type { SeasonRefresher } from './SeasonRefresher.js';

/** Lists the season orderings TMDB offers for a series and switches the user in scope to one of them. */
export class EpisodeGroupService {
  constructor(
    private readonly client: TmdbClient,
    private readonly series: SeriesRepository,
    private readonly seasons: SeasonRepository,
    private readonly refresher: SeasonRefresher,
    private readonly episodes: SeasonEpisodesService,
  ) {}

  async options(seriesId: number): Promise<EpisodeGroupOptions> {
    const series = await this.require(seriesId);
    const current = series.entryTmdbEpisodeGroup ?? null;
    const list = await this.client.episodeGroups(series.tmdbId as number);
    return {
      current,
      groups: (list.results ?? []).map((g) => ({
        id: g.id,
        name: g.name,
        type: g.type,
        groupCount: g.group_count ?? 0,
        episodeCount: g.episode_count ?? 0,
      })),
      suggested:
        series.tmdbEpisodeGroup !== null
          ? series.tmdbEpisodeGroup === current
            ? null
            : series.tmdbEpisodeGroup
          : current === null
            ? await this.suggest(series)
            : null,
    };
  }

  /**
   * Makes the user in scope follow the series by the group, or by the regular TMDB seasons for null. TMDB is asked
   * first. Then the ordering gets its rows and the user an entry in each (the stored ones are refreshed, the missing
   * ones created, see `SeasonRefresher.ensureOrdering`), then the user's ordering is switched and the user's season
   * entries of that ordering are derived again from their watches. Nothing else changes: the other users, the
   * suggestion of the series (`series.tmdb_episode_group`), the rows of the other orderings and what the user
   * wrote in them stay as they are, so switching back finds everything.
   */
  async apply(seriesId: number, episodeGroup: string | null): Promise<void> {
    const series = await this.require(seriesId);
    if ((series.entryTmdbEpisodeGroup ?? null) === episodeGroup) return;
    if (episodeGroup !== null) {
      const list = await this.client.episodeGroups(series.tmdbId as number);
      if (!(list.results ?? []).some((g) => g.id === episodeGroup)) {
        throw ApiError.badRequest(
          'unknown_episode_group',
          'TMDB has no such episode group for this series',
        );
      }
    }
    const provider = await this.refresher.providerSeasons(series.tmdbId as number, episodeGroup);
    await this.refresher.ensureOrdering(series, episodeGroup, provider);
    await this.series.update(seriesId, { entryTmdbEpisodeGroup: episodeGroup });
    await this.episodes.recomputeSeries(seriesId);
  }

  private async suggest(series: Series): Promise<string | null> {
    const unknown = (await this.seasons.listByOrdering(series.id, null))
      .filter((s) => s.number >= 1 && s.tmdbSeasonNumber === null)
      .map((s) => s.number);
    if (unknown.length === 0) return null;
    const groups = await loadSeasonsGroups(this.client, series.tmdbId as number);
    return pickSeasonsGroup(
      groups.map((g) => ({ id: g.id, seasonNumbers: mapGroupSeasons(g).map((s) => s.number) })),
      unknown,
    );
  }

  private async require(seriesId: number): Promise<Series> {
    const series = await this.series.get(seriesId);
    if (!series) throw ApiError.notFound();
    if (series.tmdbId === null) {
      throw ApiError.badRequest('no_tmdb_id', 'The series is not linked to TMDB');
    }
    return series;
  }
}
