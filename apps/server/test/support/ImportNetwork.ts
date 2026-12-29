import type { FetchFn } from '../../src/http/FetchFn.js';
import type { FakeImportSeries } from './FakeImportSeries.js';

const TMDB = 'https://api.themoviedb.org/3';
const TVMAZE = 'https://api.tvmaze.com';

/** Stands for TMDB and TVmaze with invented titles; TMDB's episode titles follow the language asked for. Any address in `failing` answers with that status. */
export class ImportNetwork {
  readonly calls: string[] = [];
  readonly failing = new Map<string, number>();
  /** Seasons, as `<tmdbId>/<number>`, whose whole answer is over the 1 MB metrack reads. */
  readonly oversized = new Set<string>();

  /** Episode groups by id: the TMDB episode ids of each of their seasons. */
  readonly groups = new Map<string, number[][]>();

  constructor(
    private readonly series: readonly FakeImportSeries[],
    private readonly movies: readonly { tmdbId: number; imdbId: string; title: string }[] = [],
  ) {}

  /** The TMDB id of an episode. */
  static episodeId(tmdbId: number, season: number, number: number): number {
    return tmdbId * 100_000 + season * 1_000 + number;
  }

  /** The day an episode aired: every season a year, every episode a day. */
  static airDate(season: number, number: number): string {
    return new Date(Date.UTC(1980 + season, 0, number)).toISOString().slice(0, 10);
  }

  readonly fetch: FetchFn = (input) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const address = `${url.origin}${url.pathname}`;
    this.calls.push(address);
    const status = this.failing.get(address);
    if (status !== undefined) return Promise.resolve(new Response('no', { status }));
    const body = address.startsWith(TVMAZE)
      ? this.tvmaze(url)
      : address.startsWith(TMDB)
        ? this.tmdb(url)
        : undefined;
    return Promise.resolve(
      body === undefined ? new Response('missing', { status: 404 }) : Response.json(body),
    );
  };

  private tvmaze(url: URL): unknown {
    const show = (found: FakeImportSeries | undefined) =>
      found && { id: found.tvmazeId, externals: { imdb: found.imdbId, thetvdb: found.tvdbId } };
    if (url.pathname === '/lookup/shows') {
      return show(this.series.find((s) => s.imdbId === url.searchParams.get('imdb')));
    }
    const [, , id, rest] = url.pathname.split('/');
    const found = this.series.find((s) => s.tvmazeId === Number(id));
    if (rest === undefined) return show(found);
    return found?.seasons.flatMap((count, i) =>
      Array.from({ length: count }, (_, n) => ({
        season: i + 1,
        number: n + 1,
        name: `Part ${n + 1}`,
        airdate: ImportNetwork.airDate(i + 1, n + 1),
      })),
    );
  }

  private tmdb(url: URL): unknown {
    if (url.pathname === '/3/search/tv') {
      const query = url.searchParams.get('query') ?? '';
      const results = this.series
        .filter(({ name }) => name.includes(query))
        .map((s) => ({
          id: s.tmdbId,
          name: s.name,
          first_air_date: '1981-01-01',
          genre_ids: [16],
        }));
      return { results: [{ id: 1, name: query, genre_ids: [18] }, ...results] };
    }
    const group = this.groups.get(url.pathname.replace('/3/tv/episode_group/', ''));
    if (group) {
      return {
        id: 'group',
        groups: group.map((ids, i) => ({
          order: i + 1,
          name: `Block ${i + 1}`,
          episodes: ids.map((id, order) => ({ id, order, name: '', air_date: '1981-01-01' })),
        })),
      };
    }
    const [, , area, id, , seasonText, , episodeText] = url.pathname.split('/');
    if (area === 'find') {
      return {
        movie_results: this.movies
          .filter((movie) => movie.imdbId === id)
          .map((movie) => ({ id: movie.tmdbId, title: movie.title, release_date: '2019-05-01' })),
        tv_results: this.series
          .filter((s) => (id?.startsWith('tt') ? s.imdbId === id : String(s.tvdbId) === id))
          .map((s) => ({ id: s.tmdbId, name: s.name, first_air_date: '1981-01-01' })),
      };
    }
    if (area === 'movie') {
      const movie = this.movies.find((m) => m.tmdbId === Number(id));
      return movie && { id: movie.tmdbId, title: movie.title, poster_path: '/movie.jpg' };
    }
    const found = this.series.find((s) => s.tmdbId === Number(id));
    if (!found) return undefined;
    if (seasonText === undefined) return this.details(found);
    const season = Number(seasonText);
    const language = url.searchParams.get('language') ?? 'en-US';
    const count = found.seasons[season - 1];
    if (count === undefined) return undefined;
    if (episodeText !== undefined) {
      const number = Number(episodeText);
      return number > count ? undefined : this.episode(found, season, number, language);
    }
    const padding = this.oversized.has(`${found.tmdbId}/${season}`)
      ? { padding: 'x'.repeat(1_100_000) }
      : {};
    return {
      ...padding,
      episodes: Array.from({ length: count }, (_, i) =>
        this.episode(found, season, i + 1, language),
      ),
    };
  }

  private episode(
    series: FakeImportSeries,
    season: number,
    number: number,
    language: string,
  ): unknown {
    return {
      id: ImportNetwork.episodeId(series.tmdbId, season, number),
      season_number: season,
      episode_number: number,
      name: `${language.startsWith('en') ? 'Part' : 'Parte'} ${number}`,
      air_date: ImportNetwork.airDate(season, number),
    };
  }

  private details(series: FakeImportSeries): unknown {
    return {
      id: series.tmdbId,
      name: series.name,
      first_air_date: '1981-01-01',
      poster_path: '/series.jpg',
      status: 'Ended',
      number_of_seasons: series.seasons.length,
      seasons: [
        { season_number: 0, name: 'Specials', episode_count: 4, air_date: '1981-01-01' },
        ...series.seasons.map((count, i) => ({
          season_number: i + 1,
          name: `Season ${i + 1}`,
          episode_count: count,
          air_date: ImportNetwork.airDate(i + 1, 1),
        })),
      ],
    };
  }
}
