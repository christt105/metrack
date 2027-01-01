import {
  importRefKey,
  joinMalEntries,
  moveToOrdering,
  placeMalEntry,
  placeUnwatchedEntry,
  planImportedMovie,
  previewSeriesImport,
  ratingFromMal,
  readAnimeTitle,
  seasonsToCheck,
  settleAnimePlaces,
  type AnimePlace,
  type AnimeTable,
  type ImportEpisodesResponse,
  type ImportRef,
  type ImportTitleMatch,
  type MalEntry,
  type MalExport,
  type PlacedEntry,
} from '@metrack/domain';
import { ApiRequestError } from '../../api/ApiRequestError';
import type { BatchProgress } from '../BatchProgress';
import type { ImportLookup } from './ImportLookup';
import type { ImportReport } from './ImportReport';
import type { ImportReportRow } from './ImportReportRow';
import type { LeftOutEntry } from './LeftOutEntry';
import type { LeftOutReason } from './LeftOutReason';
import type { MalSeriesEntry } from './MalSeriesEntry';
import { seriesReportRow } from './seriesReportRow';

type Found = Pick<ImportReportRow, 'key' | 'doubtful'> & { tmdbId: number };

const movieRef = (tmdbId: number): ImportRef => ({
  kind: 'movie',
  source: 'tmdb',
  id: String(tmdbId),
});

function placeIn(table: AnimeTable, malId: number): AnimePlace | null {
  const found = table.series[malId];
  if (!found) return null;
  const [tmdbId, season = null, offset = 0] = found;
  return { tmdbId, season, offset };
}

/** Works out what importing a MyAnimeList export would add to the library. Writes nothing. */
export class MalReportBuilder {
  private readonly leftOut: LeftOutEntry[] = [];
  private readonly report: ImportReport = {
    rows: [],
    upToDate: 0,
    unwatched: 0,
    favorites: 0,
    unmatched: [],
    unplaced: [],
    leftOut: this.leftOut,
  };
  /** Every entry the table has of each series, whether or not the export has it. */
  private readonly known = new Map<number, { malId: number; place: AnimePlace }[]>();
  /** The movies and seasons some entry already has, as `movie:<id>` and `series:<id>:<season>`. */
  private readonly claimed = new Set<string>();

  constructor(
    private readonly lookup: ImportLookup,
    private readonly table: AnimeTable,
    private readonly today: string,
  ) {
    for (const malId of Object.keys(table.series).map(Number)) {
      const place = placeIn(table, malId);
      if (!place || place.season === 0) continue;
      this.known.set(place.tmdbId, [...(this.known.get(place.tmdbId) ?? []), { malId, place }]);
    }
  }

  /** For one export only: a builder keeps the report it is making. */
  async build(
    file: MalExport,
    onProgress: (progress: BatchProgress) => void = () => {},
  ): Promise<ImportReport> {
    this.report.extras = file.extras;
    const movies: { entry: MalEntry; tmdbId: number }[] = [];
    const series = new Map<number, MalSeriesEntry[]>();
    const unknown: MalEntry[] = [];
    for (const entry of file.entries) {
      const movie = this.table.movies[entry.malId];
      const place = placeIn(this.table, entry.malId);
      if (movie !== undefined) movies.push({ entry, tmdbId: movie });
      else if (!place) unknown.push(entry);
      else if (place.season === 0) this.leaveOut(entry, 'special');
      else series.set(place.tmdbId, [...(series.get(place.tmdbId) ?? []), { entry, place }]);
    }
    const total = movies.length + series.size + unknown.length;
    let done = 0;
    const advance = (count: number): void => {
      done += count;
      onProgress({ done, total });
    };
    advance(0);
    const matches = await this.lookup.titles(
      movies.map(({ tmdbId }) => movieRef(tmdbId)),
      advance,
    );
    for (const { entry, tmdbId } of movies) {
      const match = matches.get(importRefKey(movieRef(tmdbId)));
      this.addMovie(`movie-${tmdbId}`, entry, match, false);
    }
    for (const [tmdbId, entries] of series) {
      await this.unlessUnavailable(entries, () =>
        this.addSeries({ key: `series-${tmdbId}`, tmdbId }, entries),
      );
      advance(1);
    }
    for (const entry of unknown) {
      await this.unlessUnavailable([{ entry }], () => this.addByTitle(entry));
      advance(1);
    }
    return this.report;
  }

  private leaveOut(entry: MalEntry, reason: LeftOutReason, episodes = entry.watched): void {
    this.leftOut.push({ title: entry.title, episodes, reason });
  }

  private async unlessUnavailable(
    entries: readonly { entry: MalEntry }[],
    work: () => Promise<void>,
  ): Promise<void> {
    try {
      await work();
    } catch (error) {
      const passing = error instanceof ApiRequestError && [404, 502, 503].includes(error.status);
      if (!passing) throw error;
      const reason = error.status === 404 ? 'not_found' : 'unavailable';
      this.report.unmatched.push(
        ...entries.map(({ entry: { title } }) => ({ title, reason }) as const),
      );
    }
  }

  private async addByTitle(entry: MalEntry): Promise<void> {
    const { name, season, partial } = readAnimeTitle(entry.title);
    const key = `title-${entry.malId}`;
    const match = await this.lookup.search(entry.movie ? 'movie' : 'series', name);
    if (entry.movie || match.tmdbId === null) return this.addMovie(key, entry, match, true);
    if (partial && entry.watched > 0) return this.leaveOut(entry, 'unverified');
    const place = { tmdbId: match.tmdbId, season, offset: 0 };
    return this.addSeries({ key, tmdbId: match.tmdbId, doubtful: true }, [{ entry, place }]);
  }

  private addMovie(
    key: string,
    entry: MalEntry,
    match: ImportTitleMatch | undefined,
    doubtful: boolean,
  ): void {
    if (!match || match.tmdbId === null) {
      const unavailable = match?.result === 'busy' || match?.result === 'unavailable';
      const reason = unavailable ? 'unavailable' : 'not_found';
      this.report.unmatched.push({ title: entry.title, reason });
      return;
    }
    const { tmdbId, title, year, library = null } = match;
    if (this.claimed.has(`movie:${tmdbId}`)) return this.leaveOut(entry, 'overlap');
    this.claimed.add(`movie:${tmdbId}`);
    const { status, startedOn, finishedOn, score } = entry;
    const tracking = { status, startedOn, finishedOn, rating: ratingFromMal([score]) };
    const item = { kind: 'movie' as const, key, tmdbId, watchedOn: finishedOn, tracking };
    const next = planImportedMovie(library, item);
    if (!next) {
      this.report.upToDate += 1;
      return;
    }
    this.report.rows.push({
      key,
      title: title ?? entry.title,
      year,
      seasons: [],
      added: next.status === 'completed' && library?.status !== 'completed' ? 1 : 0,
      known: 0,
      from: next.startedAt ?? next.finishedAt,
      to: next.finishedAt ?? next.startedAt,
      item,
      state: { status: next.status, rating: next.rating },
      sources: [entry.title],
      ...(doubtful ? { doubtful } : {}),
    });
  }

  private async addSeries(found: Found, entries: readonly MalSeriesEntry[]): Promise<void> {
    const { key, tmdbId, doubtful = false } = found;
    const { title, year, seasons, grouped, library } = await this.lookup.series(tmdbId);
    const regular = grouped ? (await this.lookup.series(tmdbId, true)).seasons : seasons;
    const known = this.known.get(tmdbId) ?? [];
    const check = { places: known.map((other) => other.place), entries, seasons: regular };
    const checked = await this.lookup.episodes(tmdbId, seasonsToCheck(check), true);
    const settle = settleAnimePlaces(check, checked.unread.length > 0 ? [] : checked.episodes);
    const settled = entries.flatMap(({ entry, place }): MalSeriesEntry[] => {
      const { season } = place;
      const unread = season !== null && checked.unread.some((number) => number < season);
      const now = unread ? null : settle(place);
      if (now) return [{ entry, place: now }];
      this.leaveOut(entry, unread ? 'unread' : 'unverified');
      return [];
    });
    const catalog = await this.catalogOf(tmdbId, regular, settled, checked);
    let placed = settled.flatMap(({ entry, place }): PlacedEntry[] => {
      if (entry.watched === 0) return [placeUnwatchedEntry(entry, place, regular)];
      if (this.isUnread(entry, place, catalog)) {
        this.leaveOut(entry, 'unread');
        return [];
      }
      const { season } = place;
      const length = catalog.episodes.filter((e) => e.seasonNumber === season).length;
      if (doubtful && season !== null && length !== entry.total) {
        this.leaveOut(entry, 'unverified');
        return [];
      }
      const others = known.filter(({ malId }) => malId !== entry.malId);
      return [
        placeMalEntry(
          entry,
          place,
          catalog.episodes,
          this.today,
          others.map((other) => settle(other.place) ?? other.place),
        ),
      ];
    });
    let { episodes } = catalog;
    if (grouped) {
      episodes = (await this.lookup.episodes(tmdbId, seasons)).episodes;
      placed = placed.map((entry) => moveToOrdering(entry, episodes));
    }
    const kept = this.withoutOverlaps(tmdbId, placed);
    const tracking = joinMalEntries(kept);
    if (tracking.size === 0) {
      if (kept.some(({ left }) => left === null)) this.report.upToDate += 1;
      return;
    }
    for (const season of tracking.keys()) this.claimed.add(`series:${tmdbId}:${season}`);
    const watches = kept.flatMap(({ watched }) =>
      watched.map((episode) => ({ episode, watchedOn: null })),
    );
    const preview = previewSeriesImport(watches, episodes, library, this.today, tracking);
    if (preview.seasons.length === 0) {
      this.report.upToDate += 1;
      return;
    }
    const sources = kept.filter(({ parts }) => parts.length > 0).map(({ entry }) => entry.title);
    const name = title ?? sources[0] ?? '';
    this.report.rows.push({
      ...seriesReportRow({ key, title: name, year, tmdbId }, preview),
      sources,
      ...(doubtful ? { doubtful } : {}),
    });
  }

  /** The regular episodes the entries need: their season, and the ones after it for an entry that goes past it. */
  private async catalogOf(
    tmdbId: number,
    seasons: readonly number[],
    entries: readonly MalSeriesEntry[],
    checked: ImportEpisodesResponse,
  ): Promise<ImportEpisodesResponse> {
    const watched = entries.filter(({ entry }) => entry.watched > 0);
    const wanted = seasons.filter((number) =>
      watched.some(({ place: { season } }) => season === null || season === number),
    );
    const known = new Set([
      ...checked.episodes.map(({ seasonNumber }) => seasonNumber),
      ...checked.unread,
    ]);
    const asked = await this.lookup.episodes(
      tmdbId,
      wanted.filter((number) => !known.has(number)),
      true,
    );
    const read = this.joinCatalogs(checked, asked);
    const past = watched.flatMap(({ entry, place }) =>
      this.goesPast(entry, place, read) ? [place.season ?? 0] : [],
    );
    const rest = seasons.filter(
      (number) =>
        !wanted.includes(number) && !known.has(number) && number > Math.min(...past, Infinity),
    );
    return this.joinCatalogs(read, await this.lookup.episodes(tmdbId, rest, true));
  }

  private joinCatalogs(
    one: ImportEpisodesResponse,
    other: ImportEpisodesResponse,
  ): ImportEpisodesResponse {
    return {
      episodes: [...one.episodes, ...other.episodes],
      unread: [...one.unread, ...other.unread],
      large: [],
    };
  }

  private goesPast(
    { total }: MalEntry,
    { season, offset }: AnimePlace,
    { episodes }: ImportEpisodesResponse,
  ): boolean {
    const length = episodes.filter(({ seasonNumber }) => seasonNumber === season).length;
    return season === null || offset + total > length;
  }

  private isUnread(entry: MalEntry, place: AnimePlace, catalog: ImportEpisodesResponse): boolean {
    const from = place.season ?? 0;
    const spread = this.goesPast(entry, place, catalog);
    return catalog.unread.some((season) => season === from || (spread && season > from));
  }

  /** Reports what has no place and drops the entries that claim an episode or a season another one has. */
  private withoutOverlaps(tmdbId: number, placed: readonly PlacedEntry[]): PlacedEntry[] {
    const claims = new Map<number, number>();
    for (const episode of placed.flatMap(({ watched }) => watched)) {
      claims.set(episode.tmdbId, (claims.get(episode.tmdbId) ?? 0) + 1);
    }
    return placed.filter(({ entry, parts, watched, left }) => {
      const shared =
        watched.some((episode) => (claims.get(episode.tmdbId) ?? 0) > 1) ||
        parts.some(({ season }) => this.claimed.has(`series:${tmdbId}:${season}`));
      if (shared) this.leaveOut(entry, 'overlap');
      else if (left) this.leaveOut(entry, left.reason, left.count);
      return !shared;
    });
  }
}
