import type {
  Episode,
  ImportEpisode,
  ImportEpisodesResponse,
  ImportSeriesResponse,
  Series,
  SourceEpisodesResponse,
} from '@metrack/domain';
import { ApiError } from '../api/ApiError.js';
import { HttpError } from '../http/HttpError.js';
import { ResponseTooLargeError } from '../http/ResponseTooLargeError.js';
import { mapGroupSeasonEpisodes, mapSeasonEpisodes } from '../providers/tmdb/mapSeasonEpisodes.js';
import { mapGroupSeasons } from '../providers/tmdb/mapGroupSeasons.js';
import { mapRegularSeasons } from '../providers/tmdb/mapRegularSeasons.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import type { TmdbSeasonResponse } from '../providers/tmdb/TmdbSeasonResponse.js';
import type { TvmazeClient } from '../providers/tvmaze/TvmazeClient.js';
import type { EpisodeWatchRepository } from '../storage/repositories/EpisodeWatchRepository.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import { yearFrom } from '../titles/tmdbPreview.js';

/** The language of the titles two episode lists are compared by: the one TVmaze has them in. */
const COMPARED_LANGUAGE = 'en-US';

function ordered(seasonNumber: number, episodes: readonly Episode[]): ImportEpisode[] {
  return episodes.flatMap(({ tmdbId, number, airDate, title }) =>
    tmdbId === null ? [] : [{ tmdbId, seasonNumber, number, airDate, title }],
  );
}

/**
 * Reads what a dry run of an import needs to place watched episodes: the episode lists of both services, cut down to
 * numbers, dates and titles in English, and what the user already has of the series. Writes nothing.
 */
export class ImportCatalogReader {
  constructor(
    private readonly tmdb: TmdbClient,
    private readonly tvmaze: TvmazeClient,
    private readonly series: SeriesRepository,
    private readonly seasons: SeasonRepository,
    private readonly watches: EpisodeWatchRepository,
  ) {}

  /**
   * The seasons of a TMDB series, in the ordering the user follows when they have it, and what they recorded of it.
   * With `regular` the seasons are always TMDB's own.
   */
  async describe(tmdbId: number, regular = false): Promise<ImportSeriesResponse> {
    const series = await this.series.findByTmdbId(tmdbId);
    const group = series?.entryTmdbEpisodeGroup ?? null;
    const found = await this.ask(async () => {
      if (group !== null && !regular) {
        return { seasons: mapGroupSeasons(await this.tmdb.episodeGroup(group)) };
      }
      const { name, first_air_date, seasons } = await this.tmdb.tvReleases(tmdbId);
      return { name, firstAirDate: first_air_date, seasons: mapRegularSeasons(seasons) };
    });
    return {
      tmdbId,
      title: found.name ?? series?.title ?? null,
      year: yearFrom(found.firstAirDate ?? series?.firstAirDate ?? undefined),
      seasons: found.seasons.map((season) => season.number),
      grouped: group !== null,
      library: series ? await this.library(series, group) : null,
    };
  }

  /** The episodes of some of those seasons. An episode group comes whole, whichever seasons are asked for. */
  async episodes(
    tmdbId: number,
    numbers: readonly number[],
    regular = false,
  ): Promise<ImportEpisodesResponse> {
    const series = regular ? undefined : await this.series.findByTmdbId(tmdbId);
    const group = series?.entryTmdbEpisodeGroup ?? null;
    if (group !== null) {
      const found = await this.ask(() => this.tmdb.episodeGroup(group, COMPARED_LANGUAGE));
      return {
        episodes: mapGroupSeasons(found).flatMap(({ number }) =>
          ordered(number, mapGroupSeasonEpisodes(found, number) ?? []),
        ),
        unread: [],
      };
    }
    const result: ImportEpisodesResponse = { episodes: [], unread: [] };
    for (const number of numbers) {
      const season = await this.ask(() => this.seasonOrNothing(tmdbId, number));
      if (season) result.episodes.push(...ordered(number, mapSeasonEpisodes(season)));
      else result.unread.push(number);
    }
    return result;
  }

  /** The regular episodes of a TVmaze show, in its own numbering. */
  async tvmazeEpisodes(showId: number): Promise<SourceEpisodesResponse> {
    const episodes = await this.ask(() => this.tvmaze.episodes(showId));
    if (!episodes) throw ApiError.notFound('TVmaze has no such show');
    return {
      episodes: episodes.flatMap(({ season, number, name, airdate }) =>
        number === null ? [] : [{ season, number, title: name || null, airDate: airdate || null }],
      ),
    };
  }

  private async library(
    series: Series,
    group: string | null,
  ): Promise<ImportSeriesResponse['library']> {
    const entry = await this.watches.getEntry(series.id);
    const seasons = await this.seasons.listByOrdering(series.id, group);
    return {
      seasons: seasons.map((season) => ({
        number: season.tmdbSeasonNumber ?? season.number,
        ownNumber: season.number,
        status: season.status,
        startedAt: season.startedAt,
        finishedAt: season.finishedAt,
        rating: season.rating,
      })),
      recorded: Object.keys(entry?.watched ?? {}),
      skipped: entry?.skipped ?? [],
    };
  }

  /** Undefined for a season TMDB does not have or answers with more than metrack reads at once. */
  private async seasonOrNothing(
    tmdbId: number,
    number: number,
  ): Promise<TmdbSeasonResponse | undefined> {
    try {
      return await this.tmdb.season(tmdbId, number, COMPARED_LANGUAGE);
    } catch (error) {
      const missing = error instanceof HttpError && error.status === 404;
      if (missing || error instanceof ResponseTooLargeError) return undefined;
      throw error;
    }
  }

  private async ask<T>(request: () => Promise<T>): Promise<T> {
    try {
      return await request();
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) throw ApiError.notFound();
      if (error instanceof HttpError && error.status === 429) {
        throw new ApiError(503, 'source_busy', 'The service asked to slow down, try again shortly');
      }
      throw new ApiError(502, 'source_unavailable', 'The service could not be reached');
    }
  }
}
