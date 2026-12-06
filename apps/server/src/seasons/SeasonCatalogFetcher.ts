import type { Episode, SeasonEpisodes, Series } from '@metrack/domain';
import { ResponseTooLargeError } from '../http/ResponseTooLargeError.js';
import { mapGroupSeasonEpisodes, mapSeasonEpisodes } from '../providers/tmdb/mapSeasonEpisodes.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import { EpisodeChunkLoader } from './EpisodeChunkLoader.js';
import type { FetchableSeason } from './FetchableSeason.js';
import { EpisodeProviderError } from './EpisodeProviderError.js';
import { fromProvider } from './fromProvider.js';

/**
 * Fetches the shared episode catalog of a season from TMDB, following the ordering of the season's row: one
 * request for the season of its episode group, one for a regular season, or, when a regular season is over 1 MB,
 * one chunk of single episodes per call until it is complete. Resolves to nothing when TMDB cannot answer;
 * storing the result is up to the caller.
 */
export class SeasonCatalogFetcher {
  constructor(
    private readonly tmdb: TmdbClient | undefined,
    private readonly now: () => Date,
  ) {}

  async fetch(
    season: FetchableSeason,
    series: Pick<Series, 'tmdbId'>,
    stored: SeasonEpisodes | undefined,
  ): Promise<SeasonEpisodes | undefined> {
    const { tmdb } = this;
    if (!tmdb || series.tmdbId === null) return undefined;
    const tmdbId = series.tmdbId;
    const providerNumber = season.tmdbSeasonNumber ?? season.number;
    const catalog = (episodes: Episode[], complete: boolean): SeasonEpisodes => ({
      seasonId: season.id,
      episodes,
      source: 'tmdb',
      fetchedAt: this.now().toISOString(),
      complete,
    });
    try {
      if (season.episodeGroup) {
        const group = season.episodeGroup;
        const episodes = await fromProvider(async () =>
          mapGroupSeasonEpisodes(await tmdb.episodeGroup(group), providerNumber),
        );
        return episodes && episodes.length > 0 ? catalog(episodes, true) : undefined;
      }
      const continuing = stored !== undefined && (!stored.complete || stored.refill !== undefined);
      if (!continuing) {
        try {
          const episodes = await fromProvider(async () =>
            mapSeasonEpisodes(await tmdb.season(tmdbId, providerNumber)),
          );
          return episodes.length > 0 ? catalog(episodes, true) : undefined;
        } catch (error) {
          if (
            !(error instanceof EpisodeProviderError) ||
            !(error.cause instanceof ResponseTooLargeError)
          ) {
            throw error;
          }
        }
      }
      const have =
        stored === undefined ? [] : stored.complete ? (stored.refill ?? []) : stored.episodes;
      const chunk = await new EpisodeChunkLoader(tmdb).load(
        tmdbId,
        providerNumber,
        season.episodeCount,
        have,
      );
      if (!chunk) return undefined;
      if (chunk.complete) return catalog(chunk.episodes, true);
      if (stored?.complete) return { ...stored, refill: chunk.episodes };
      return catalog(chunk.episodes, false);
    } catch (error) {
      if (error instanceof EpisodeProviderError) return undefined;
      throw error;
    }
  }
}
