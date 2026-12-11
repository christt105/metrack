import { readClock } from '../../alerts/readClock.js';
import type { MovieRelease } from '../../alerts/MovieRelease.js';
import type { ReleaseSource } from '../../alerts/ReleaseSource.js';
import type { SeriesRelease } from '../../alerts/SeriesRelease.js';
import type { SeriesAiring } from '../../seasons/SeriesAiring.js';
import type { SeriesAiringSource } from '../../seasons/SeriesAiringSource.js';
import {
  hasFlatrateInSpain,
  movieOfficialDate,
  movieReleaseDate,
  movieSpainDate,
} from './mapRelease.js';
import { groupEpisodePosition } from './groupEpisodePosition.js';
import { mapGroupSeasons } from './mapGroupSeasons.js';
import { emptyToNull } from './mapTitle.js';
import type { TmdbClient } from './TmdbClient.js';
import type { TmdbReleaseResponse } from './TmdbReleaseResponse.js';

const TIME_ZONE = 'Europe/Madrid';
const POSTER_BASE = 'https://image.tmdb.org/t/p/w500';

function posterUrl(path: string | null | undefined): string | null {
  return path ? `${POSTER_BASE}${path}` : null;
}

function nextEpisodeOf(response: TmdbReleaseResponse): SeriesAiring['nextEpisode'] {
  const next = response.next_episode_to_air;
  return next?.air_date
    ? {
        seasonNumber: next.season_number,
        episodeNumber: next.episode_number,
        airDate: next.air_date,
        name: emptyToNull(next.name ?? undefined),
      }
    : null;
}

/** Reads release dates and Spanish providers from TMDB, and what a series' details say about its episodes. */
export class TmdbReleaseSource implements ReleaseSource, SeriesAiringSource {
  constructor(
    private readonly client: TmdbClient,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * With an episode group the seasons and the next episode are those of that ordering. A next episode the
   * group does not hold yet starts the season after the group's last one.
   */
  async series(tmdbId: number, episodeGroup: string | null = null): Promise<SeriesRelease> {
    const response = await this.client.tvReleases(tmdbId);
    const nextEpisode = nextEpisodeOf(response);
    const release: SeriesRelease = {
      posterUrl: posterUrl(response.poster_path),
      numberOfSeasons: response.number_of_seasons ?? 0,
      seasons: (response.seasons ?? []).map((s) => ({
        number: s.season_number,
        name: emptyToNull(s.name),
        overview: emptyToNull(s.overview),
        airDate: emptyToNull(s.air_date ?? undefined),
        episodeCount: s.episode_count ?? null,
      })),
      nextEpisode,
      flatrateEs: hasFlatrateInSpain(response),
    };
    if (episodeGroup === null) return release;

    const group = await this.client.episodeGroup(episodeGroup);
    const seasons = mapGroupSeasons(group).map((s) => ({
      number: s.number,
      name: s.title,
      overview: s.overview,
      airDate: s.firstAirDate,
      episodeCount: s.episodeCount,
    }));
    let grouped = null;
    if (nextEpisode !== null && nextEpisode.seasonNumber >= 1) {
      const position = groupEpisodePosition(
        group,
        nextEpisode.seasonNumber,
        nextEpisode.episodeNumber,
      );
      if (position) {
        grouped = { ...position, airDate: nextEpisode.airDate, name: nextEpisode.name };
      } else {
        const guessed = Math.max(0, ...seasons.map((s) => s.number)) + 1;
        seasons.push({
          number: guessed,
          name: null,
          overview: null,
          airDate: nextEpisode.airDate,
          episodeCount: null,
        });
        grouped = {
          seasonNumber: guessed,
          episodeNumber: 1,
          airDate: nextEpisode.airDate,
          name: nextEpisode.name,
        };
      }
    }
    return {
      ...release,
      numberOfSeasons: Math.max(0, ...seasons.map((s) => s.number)),
      seasons,
      nextEpisode: grouped,
    };
  }

  /** One request for the series details, in TMDB's regular season numbering. */
  async airing(tmdbId: number): Promise<SeriesAiring> {
    const response = await this.client.tvReleases(tmdbId);
    return {
      status: emptyToNull(response.status),
      lastAirDate: emptyToNull(response.last_episode_to_air?.air_date ?? undefined),
      nextEpisode: nextEpisodeOf(response),
      seasons: (response.seasons ?? []).map((s) => ({
        number: s.season_number,
        episodeCount: s.episode_count ?? null,
      })),
    };
  }

  async movie(tmdbId: number): Promise<MovieRelease> {
    const response = await this.client.movieReleases(tmdbId);
    const today = readClock(this.now(), TIME_ZONE).date;
    return {
      posterUrl: posterUrl(response.poster_path),
      releaseDate: movieReleaseDate(response, today),
      officialDate: movieOfficialDate(response, today),
      spainDate: movieSpainDate(response, today),
      flatrateEs: hasFlatrateInSpain(response),
    };
  }
}
