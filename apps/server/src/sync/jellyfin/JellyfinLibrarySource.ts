import type { LibraryEpisode, LibrarySeason, LibrarySeries } from '@metrack/domain';
import type { Library } from '../Library.js';
import type { LibrarySource } from '../LibrarySource.js';
import type { JellyfinClient } from './JellyfinClient.js';
import type { JellyfinItem } from './JellyfinItem.js';
import { providerId } from './providerId.js';
import { ticksToSeconds } from './ticksToSeconds.js';

function dateOf(value: string | null | undefined): string | null {
  return value ? value.slice(0, 10) : null;
}

function playedAtOf(item: JellyfinItem): { playedAt?: string } {
  const playedAt = item.UserData?.LastPlayedDate;
  return playedAt ? { playedAt } : {};
}

function alternatesOf(
  item: JellyfinItem,
  sources: ReadonlyMap<string, string[]>,
): { alternateIds?: string[] } {
  const alternateIds = (sources.get(item.Id) ?? []).filter((id) => id !== item.Id);
  return alternateIds.length > 0 ? { alternateIds } : {};
}

function toEpisode(item: JellyfinItem, sources: ReadonlyMap<string, string[]>): LibraryEpisode {
  return {
    jellyfinId: item.Id,
    number: item.IndexNumber ?? null,
    name: item.Name ?? null,
    airDate: dateOf(item.PremiereDate),
    runtimeSeconds: ticksToSeconds(item.RunTimeTicks),
    available: item.LocationType !== 'Virtual',
    ...alternatesOf(item, sources),
    played: item.UserData?.Played === true,
    ...playedAtOf(item),
    tvdbId: providerId(item, 'Tvdb'),
    tmdbId: providerId(item, 'Tmdb'),
  };
}

/** Builds the library from the Jellyfin API: movies, and for every series its seasons, episodes and provider ids. */
export class JellyfinLibrarySource implements LibrarySource {
  constructor(private readonly client: JellyfinClient) {}

  async load(): Promise<Library> {
    const movieItems = await this.client.listMovies();
    const movieSources = await this.sourcesOf(movieItems);
    const movies = movieItems.map((item) => ({
      jellyfinId: item.Id,
      title: item.Name ?? '',
      year: item.ProductionYear ?? null,
      tmdbId: providerId(item, 'Tmdb'),
      runtimeSeconds: ticksToSeconds(item.RunTimeTicks),
      ...alternatesOf(item, movieSources),
      played: item.UserData?.Played === true,
      ...playedAtOf(item),
    }));
    const series: LibrarySeries[] = [];
    for (const item of await this.client.listSeries()) {
      series.push({
        jellyfinId: item.Id,
        title: item.Name ?? '',
        year: item.ProductionYear ?? null,
        tmdbId: providerId(item, 'Tmdb'),
        tvdbId: providerId(item, 'Tvdb'),
        seasons: await this.loadSeasons(item.Id),
      });
    }
    return { movies, series };
  }

  private async loadSeasons(seriesId: string): Promise<LibrarySeason[]> {
    const [seasons, episodes] = await Promise.all([
      this.client.listSeasons(seriesId),
      this.client.listEpisodes(seriesId),
    ]);
    const sources = await this.sourcesOf(episodes);
    return seasons.flatMap((season) =>
      season.IndexNumber === null || season.IndexNumber === undefined
        ? []
        : [
            {
              jellyfinId: season.Id,
              number: season.IndexNumber,
              title: null,
              episodes: episodes
                .filter((e) => e.SeasonId === season.Id)
                .map((e) => toEpisode(e, sources)),
            },
          ],
    );
  }

  private sourcesOf(items: readonly JellyfinItem[]): Promise<Map<string, string[]>> {
    return this.client.listMediaSourceIds(
      items.filter((item) => (item.MediaSourceCount ?? 1) > 1).map((item) => item.Id),
    );
  }
}
