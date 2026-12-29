import {
  importRefKey,
  matchByVerifiedCount,
  matchSourceEpisodes,
  previewSeriesImport,
  type CornPopExport,
  type CornPopMovie,
  type CornPopShow,
  type ImportTitleMatch,
} from '@metrack/domain';
import { ApiRequestError } from '../../api/ApiRequestError';
import type { BatchProgress } from '../BatchProgress';
import type { ImportLookup } from './ImportLookup';
import type { ImportReport } from './ImportReport';
import { seriesReportRow } from './seriesReportRow';
import type { UnplacedReason } from './UnplacedReason';

type Matches = ReadonlyMap<string, ImportTitleMatch>;

/** Works out what importing a CornPop export would add to the library. Writes nothing. */
export class CornPopReportBuilder {
  constructor(private readonly lookup: ImportLookup) {}

  async build(
    file: CornPopExport,
    today: string,
    onProgress: (progress: BatchProgress) => void = () => {},
  ): Promise<ImportReport> {
    const shows = file.shows.filter((show) => show.watched.length > 0);
    const movies = file.movies.filter((movie) => movie.watched);
    const report: ImportReport = {
      rows: [],
      upToDate: 0,
      unwatched: file.shows.length + file.movies.length - shows.length - movies.length,
      favorites: [...file.shows, ...file.movies].filter((title) => title.favorite).length,
      unmatched: [],
      unplaced: [],
    };
    const refs = [
      ...shows.flatMap(({ ref }) => (ref?.kind === 'series' ? [ref] : [])),
      ...movies.flatMap(({ ref }) => (ref?.kind === 'movie' ? [ref] : [])),
    ];
    const total = new Set(refs.map(importRefKey)).size + shows.length;
    let done = 0;
    const advance = (count: number): void => {
      done += count;
      onProgress({ done, total });
    };
    advance(0);
    const matches = await this.lookup.titles(refs, advance);
    for (const [index, movie] of movies.entries()) {
      this.addMovie(report, `movie-${index}`, movie, matches);
    }
    for (const [index, show] of shows.entries()) {
      try {
        await this.addShow(report, `series-${index}`, show, matches, file.exportedOn, today);
      } catch (error) {
        const passing = error instanceof ApiRequestError && [404, 502, 503].includes(error.status);
        if (!passing) throw error;
        report.unmatched.push({ title: show.title, reason: 'unavailable' });
      }
      advance(1);
    }
    return report;
  }

  private matchOf(
    report: ImportReport,
    kind: 'movie' | 'series',
    { title, ref }: CornPopShow | CornPopMovie,
    matches: Matches,
  ): (ImportTitleMatch & { tmdbId: number }) | null {
    const match = ref?.kind === kind ? matches.get(importRefKey(ref)) : undefined;
    if (match && match.tmdbId !== null) return { ...match, tmdbId: match.tmdbId };
    const unavailable = match?.result === 'busy' || match?.result === 'unavailable';
    report.unmatched.push({ title, reason: unavailable ? 'unavailable' : 'not_found' });
    return null;
  }

  private addMovie(report: ImportReport, key: string, movie: CornPopMovie, matches: Matches): void {
    const match = this.matchOf(report, 'movie', movie, matches);
    if (!match) return;
    if (match.tracked) {
      report.upToDate += 1;
      return;
    }
    report.rows.push({
      key,
      title: match.title ?? movie.title,
      year: match.year ?? movie.year,
      seasons: [],
      added: 1,
      known: 0,
      from: movie.watchedOn,
      to: movie.watchedOn,
      item: { kind: 'movie', key, tmdbId: match.tmdbId, watchedOn: movie.watchedOn },
    });
  }

  private async addShow(
    report: ImportReport,
    key: string,
    show: CornPopShow,
    matches: Matches,
    exportedOn: string,
    today: string,
  ): Promise<void> {
    const match = this.matchOf(report, 'series', show, matches);
    if (!match) return;
    const { tmdbId, tvmazeId } = match;
    const { seasons, library } = await this.lookup.series(tmdbId);
    const { episodes, unread } = await this.lookup.episodes(tmdbId, seasons);
    const source = tvmazeId === null ? null : await this.lookup.tvmazeEpisodes(tvmazeId);
    const places = source
      ? matchSourceEpisodes(source, episodes)
      : matchByVerifiedCount(show.watched, show.totalEpisodes, exportedOn, episodes);
    const titles = new Map(source?.map((e) => [`s${e.season}e${e.number}`, e.title]));
    const placed = show.watched.flatMap(({ season, number, watchedOn }) => {
      const episode = places.get(`s${season}e${number}`);
      return episode ? [{ episode, watchedOn }] : [];
    });
    const reason: UnplacedReason =
      unread.length > 0 ? 'unread' : source ? 'no_match' : 'unverified';
    const unplaced = show.watched
      .filter(({ season, number }) => !places.has(`s${season}e${number}`))
      .map(({ season, number }) => ({
        season,
        number,
        title: titles.get(`s${season}e${number}`) ?? null,
        reason: season === 0 ? ('special' as const) : reason,
      }));
    const title = match.title ?? show.title;
    if (unplaced.length > 0) report.unplaced.push({ title, episodes: unplaced });
    if (placed.length === 0) return;
    const preview = previewSeriesImport(placed, episodes, library, today);
    if (preview.added === 0) report.upToDate += 1;
    else report.rows.push(seriesReportRow({ key, title, year: match.year, tmdbId }, preview));
  }
}
