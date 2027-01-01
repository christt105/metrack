import {
  importRefKey,
  placeListyEpisodes,
  placeListyMarked,
  placeListySeasons,
  planImportedMovie,
  previewSeriesImport,
  type ImportRef,
  type ImportWorkKind,
  type ImportWorkMatchRequest,
  planImportedWork,
  type ImportTitleMatch,
  type ListyBook,
  type ListyExport,
  type ListyWork,
  type ListySeries,
  type ListyTitle,
  type ListyWatches,
  type PlacedWatch,
} from '@metrack/domain';
import { ApiRequestError } from '../../api/ApiRequestError';
import type { BatchProgress } from '../BatchProgress';
import type { ImportLookup } from './ImportLookup';
import type { ImportReport } from './ImportReport';
import type { ImportReportRow } from './ImportReportRow';
import { seriesReportRow } from './seriesReportRow';
import type { ImportWorkClaim } from './ImportWorkClaim';
import { settleImportWorks } from './settleImportWorks';
import type { UnplacedEpisode } from './UnplacedEpisode';

const movieRef = (tmdbId: number): ImportRef => ({
  kind: 'movie',
  source: 'tmdb',
  id: String(tmdbId),
});

const hasTicked = (show: ListySeries): boolean =>
  show.seasons.some((season) => season.watched?.includes(true));

/** Works out what importing Listy lists would add to the library. Writes nothing. */
export class ListyReportBuilder {
  constructor(private readonly lookup: ImportLookup) {}

  async build(
    file: ListyExport,
    today: string,
    onProgress: (progress: BatchProgress) => void = () => {},
  ): Promise<ImportReport> {
    const report: ImportReport = {
      rows: [],
      upToDate: 0,
      unwatched: 0,
      favorites: 0,
      unmatched: [],
      unplaced: [],
      leftOut: [],
      unsupportedLists: file.unsupportedLists,
    };
    const refs = file.movies.flatMap(({ tmdbId }) => (tmdbId === null ? [] : [movieRef(tmdbId)]));
    const works: [ImportWorkKind, ListyWork | ListyBook][] = [
      ...file.games.map((game): [ImportWorkKind, ListyWork] => ['game', game]),
      ...file.books.map((book): [ImportWorkKind, ListyBook] => ['book', book]),
    ];
    const total = refs.length + file.series.length + works.length;
    let done = 0;
    const advance = (count: number): void => {
      done += count;
      onProgress({ done, total });
    };
    advance(0);
    const matches = await this.lookup.titles(refs, advance);
    for (const movie of file.movies) this.addMovie(report, movie, matches);
    for (const show of file.series) {
      const { title, tmdbId } = show;
      if (tmdbId === null) {
        report.unmatched.push({ title, reason: 'no_id' });
      } else {
        try {
          await this.addShow(report, show, tmdbId, today);
        } catch (error) {
          const passing =
            error instanceof ApiRequestError && [404, 502, 503].includes(error.status);
          if (!passing) throw error;
          const reason = error.status === 404 ? 'not_found' : 'unavailable';
          report.unmatched.push({ title, reason });
        }
      }
      advance(1);
    }
    const claims: ImportWorkClaim[] = [];
    for (const [kind, work] of works) {
      const claim = await this.claimWork(report, kind, work);
      if (claim) claims.push(claim);
      advance(1);
    }
    settleImportWorks(report, claims);
    return report;
  }

  /** What a game or book is matched to; one that cannot be matched goes straight to the report. */
  private async claimWork(
    report: ImportReport,
    kind: ImportWorkKind,
    work: ListyWork | ListyBook,
  ): Promise<ImportWorkClaim | undefined> {
    const { title, year } = work;
    const author = 'author' in work ? work.author : null;
    if (kind === 'game' ? year === null : author === null) {
      report.unmatched.push({ title, reason: 'no_data' });
      return;
    }
    const request: ImportWorkMatchRequest = { kind, title, year, author };
    let match;
    try {
      match = await this.lookup.work(request);
    } catch (error) {
      if (!(error instanceof ApiRequestError)) throw error;
      if (error.code === 'provider_not_configured') {
        report.unmatched.push({ title, reason: 'no_provider' });
        return;
      }
      if (![502, 503].includes(error.status)) throw error;
      report.unmatched.push({ title, reason: 'unavailable' });
      return;
    }
    const { result, pick } = match;
    if (!pick) {
      const reason = result === 'not_found' ? 'no_match' : 'unavailable';
      report.unmatched.push({ title, reason });
      return;
    }
    const { candidate, certainty } = pick;
    const doubtful = certainty === 'doubtful';
    const id = candidate.entryId !== null ? `entry-${candidate.entryId}` : candidate.externalId;
    const key = `${kind}-${id}`;
    const item = {
      kind,
      key,
      externalId: candidate.externalId,
      entryId: candidate.entryId,
      completed: work.marked,
      completedOn: work.marked ? work.doneOn : null,
    };
    const claim = { title, key, doubtful };
    const next = planImportedWork(candidate.library, item);
    if (!next) return { ...claim, row: null };
    const previous = candidate.library?.status;
    return {
      ...claim,
      row: {
        key,
        title: candidate.titles[0] ?? title,
        year: candidate.year,
        seasons: [],
        added: 0,
        known: 0,
        from: item.completedOn,
        to: item.completedOn,
        item,
        state: { status: next.status, rating: null },
        ...(previous !== undefined && previous !== next.status ? { previous } : {}),
        ...(kind === 'book' ? { authors: candidate.authors } : {}),
        ...(doubtful
          ? { doubtful: true, sources: [year === null ? title : `${title} (${year})`] }
          : {}),
      },
    };
  }

  private addMovie(
    report: ImportReport,
    movie: ListyTitle,
    matches: ReadonlyMap<string, ImportTitleMatch>,
  ): void {
    const { tmdbId } = movie;
    if (tmdbId === null) {
      report.unmatched.push({ title: movie.title, reason: 'no_id' });
      return;
    }
    const match = matches.get(importRefKey(movieRef(tmdbId)));
    if (!match || match.tmdbId === null) {
      const unavailable = match?.result === 'busy' || match?.result === 'unavailable';
      const reason = unavailable ? 'unavailable' : 'not_found';
      report.unmatched.push({ title: movie.title, reason });
      return;
    }
    const key = `movie-${tmdbId}`;
    const watched = { kind: 'movie' as const, key, tmdbId, watchedOn: movie.doneOn };
    const planned = {
      status: 'planned' as const,
      startedOn: null,
      finishedOn: null,
      rating: null,
    };
    const item = movie.marked ? watched : { ...watched, watchedOn: null, tracking: planned };
    const next = planImportedMovie(match.library ?? null, item);
    if (!next) {
      report.upToDate += 1;
      return;
    }
    report.rows.push({
      key,
      title: match.title ?? movie.title,
      year: match.year,
      seasons: [],
      added: next.status === 'completed' ? 1 : 0,
      known: 0,
      from: item.watchedOn,
      to: item.watchedOn,
      item,
      state: { status: next.status, rating: next.rating },
    });
  }

  private plannedRow(
    title: { key: string; title: string; year: number | null; tmdbId: number },
    season: number,
    today: string,
  ): ImportReportRow {
    const planned = { status: 'planned' as const, startedOn: null, finishedOn: null, rating: null };
    const tracking = new Map([[season, planned]]);
    return seriesReportRow(title, previewSeriesImport([], [], null, today, tracking));
  }

  private async addShow(
    report: ImportReport,
    show: ListySeries,
    tmdbId: number,
    today: string,
  ): Promise<void> {
    const { title, year, seasons, grouped, library } = await this.lookup.series(tmdbId);
    const regular = grouped ? (await this.lookup.series(tmdbId, true)).seasons : seasons;
    const name = title ?? show.title;
    const key = `series-${tmdbId}`;
    const ticked = hasTicked(show);
    if (!show.marked && !ticked) {
      const first = regular[0];
      if (first === undefined) report.unwatched += 1;
      else if (library) report.upToDate += 1;
      else report.rows.push(this.plannedRow({ key, title: name, year, tmdbId }, first, today));
      return;
    }
    const whole = show.marked && !ticked;
    const until = show.doneOn ?? show.updatedOn;
    if (whole && until === null) {
      report.leftOut?.push({ title: name, episodes: 0, reason: 'no_day' });
      return;
    }
    const places = whole ? [] : placeListySeasons(show.seasons, regular);
    const wanted = whole
      ? regular
      : places.flatMap(({ number }) => (number === null || number === 0 ? [] : [number]));
    const catalog = await this.lookup.episodes(tmdbId, wanted, true);
    let found: ListyWatches;
    if (whole) {
      const placed = placeListyMarked(catalog.episodes, until ?? today, show.doneOn);
      found = { placed, unplaced: [] };
      if (catalog.unread.length > 0) {
        report.leftOut?.push({ title: name, episodes: 0, reason: 'unread' });
      } else if (placed.length === 0) {
        report.leftOut?.push({ title: name, episodes: 0, reason: 'not_aired' });
      }
    } else {
      found = placeListyEpisodes(places, catalog.episodes, catalog.unread);
    }
    const unplaced: UnplacedEpisode[] = found.unplaced.map((episode) => ({
      ...episode,
      title: null,
    }));
    let { placed } = found;
    let { episodes } = catalog;
    if (grouped && placed.length > 0) {
      episodes = (await this.lookup.episodes(tmdbId, seasons)).episodes;
      const byId = new Map(episodes.map((episode) => [episode.tmdbId, episode]));
      placed = placed.flatMap(({ episode, watchedOn }): PlacedWatch[] => {
        const own = byId.get(episode.tmdbId);
        if (own) return [{ episode: own, watchedOn }];
        const { seasonNumber: season, number } = episode;
        unplaced.push({ season, number, title: null, reason: 'no_match' });
        return [];
      });
    }
    if (unplaced.length > 0) report.unplaced.push({ title: name, episodes: unplaced });
    if (placed.length === 0) return;
    const preview = previewSeriesImport(placed, episodes, library, today);
    if (preview.added === 0) {
      report.upToDate += 1;
      return;
    }
    report.rows.push({
      ...seriesReportRow({ key, title: name, year, tmdbId }, preview),
      ...(whole && until !== null ? { deducedUpTo: until } : {}),
    });
  }
}
