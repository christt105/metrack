import type { EntityRef, SearchResult } from '@metrack/domain';
import { ApiError } from '../api/ApiError.js';
import { emptySeries } from '../media/emptyEntities.js';
import type { MetadataCache } from '../metadata/MetadataCache.js';
import { mapGroupSeasons } from '../providers/tmdb/mapGroupSeasons.js';
import { mapRegularSeasons } from '../providers/tmdb/mapRegularSeasons.js';
import { clean, emptyToNull } from '../providers/tmdb/mapTitle.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import type { SeasonRefresher } from '../seasons/SeasonRefresher.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import { parseNumericId } from './parseExternalId.js';
import type { TitleProvider } from './TitleProvider.js';
import { TMDB_POSTER_PREVIEW, yearFrom } from './tmdbPreview.js';

export class TmdbSeriesProvider implements TitleProvider {
  readonly type = 'series';
  readonly provider = 'tmdb';

  constructor(
    private readonly client: TmdbClient,
    private readonly series: SeriesRepository,
    private readonly refresher: SeasonRefresher,
    private readonly cache: MetadataCache,
  ) {}

  async search(query: string, year: number | null): Promise<SearchResult[]> {
    const response = await this.client.search('tv', query, year);
    return Promise.all(
      (response.results ?? []).map(async (r) => ({
        type: 'series',
        provider: this.provider,
        externalId: String(r.id),
        title: r.name ?? '',
        originalTitle: emptyToNull(r.original_name),
        year: yearFrom(r.first_air_date),
        overview: clean(r.overview),
        posterUrl: r.poster_path ? `${TMDB_POSTER_PREVIEW}${r.poster_path}` : null,
        existingId: (await this.series.findByTmdbId(r.id))?.id ?? null,
      })),
    );
  }

  /**
   * Creates the series and, in the ordering the user starts in (the group the series suggests, or the regular
   * seasons), one planned season per TMDB season (specials are skipped); the rows other users already have in that
   * ordering are reused.
   */
  async add(externalId: string): Promise<EntityRef> {
    const tmdbId = parseNumericId(externalId);
    const existing = await this.series.findByTmdbId(tmdbId);
    if (existing) {
      throw ApiError.conflict('already_added', 'That series is already in the tracker', {
        existingId: existing.id,
      });
    }
    const details = await this.client.tv(tmdbId);
    const series = await this.series.create({
      ...emptySeries(),
      tmdbId,
      title: details.name ?? `TMDB ${tmdbId}`,
    });
    let group = series.entryTmdbEpisodeGroup ?? null;
    let provider = mapRegularSeasons(details.seasons);
    if (group !== null) {
      try {
        provider = mapGroupSeasons(await this.client.episodeGroup(group));
      } catch {
        group = null;
        await this.series.update(series.id, { entryTmdbEpisodeGroup: null });
      }
    }
    await this.refresher.ensureOrdering(series, group, provider);
    await this.cache.refresh('series', series.id, true, { pinStored: false });
    return { type: 'series', id: series.id };
  }
}
