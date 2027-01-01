import {
  IMPORT_MATCH_BATCH_SIZE,
  IMPORT_SEASONS_PER_READ,
  importRefKey,
  type ImportEpisode,
  type ImportEpisodesResponse,
  type ImportRef,
  type ImportSeriesResponse,
  type ImportTitleMatch,
  type ImportWorkMatch,
  type ImportWorkMatchRequest,
  type SourceEpisode,
} from '@metrack/domain';
import { ApiRequestError } from '../../api/ApiRequestError';
import type { ImportApi } from '../../api/areas/ImportApi';
import { retryWhileBusy } from './retryWhileBusy';

const isBusy = (error: unknown): boolean =>
  error instanceof ApiRequestError && error.code === 'source_busy';

/** The questions of a dry run, split into requests the server accepts and asked again when a service is busy. */
export class ImportLookup {
  constructor(
    private readonly api: ImportApi,
    private readonly wait: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  /** What TMDB has for each reference, by `importRefKey`. `onAnswer` gets how many more are answered. */
  async titles(
    refs: readonly ImportRef[],
    onAnswer: (count: number) => void = () => {},
  ): Promise<Map<string, ImportTitleMatch>> {
    const keys = [...new Set(refs.map(importRefKey))];
    const found = new Map<string, ImportTitleMatch>();
    for (let i = 0; i < keys.length; i += IMPORT_MATCH_BATCH_SIZE) {
      let asked = keys.slice(i, i + IMPORT_MATCH_BATCH_SIZE);
      await retryWhileBusy(
        async () => {
          for (const title of (await this.api.matchTitles(asked)).titles) {
            found.set(title.ref, title);
          }
          asked = asked.filter((key) => found.get(key)?.result === 'busy');
          return asked.length;
        },
        (busy) => busy > 0,
        this.wait,
      );
      onAnswer(Math.min(IMPORT_MATCH_BATCH_SIZE, keys.length - i));
    }
    return found;
  }

  /** The seasons TMDB has of a series, and what the library has of it. With `regular`, never an episode group's. */
  series(tmdbId: number, regular = false): Promise<ImportSeriesResponse> {
    return this.whenFree(() => this.api.series(tmdbId, regular));
  }

  /** The animated title TMDB finds first by name. */
  search(kind: ImportRef['kind'], title: string): Promise<ImportTitleMatch> {
    return retryWhileBusy(
      () => this.api.search(kind, title),
      ({ result }) => result === 'busy',
      this.wait,
    );
  }

  /** What a game or book is on its provider or in the library. */
  work(request: ImportWorkMatchRequest): Promise<ImportWorkMatch> {
    return retryWhileBusy(
      () => this.api.matchWork(request),
      ({ result }) => result === 'busy',
      this.wait,
    );
  }

  /** The TMDB episodes of all these seasons. One too large to read at once takes a request every few episodes. */
  async episodes(
    tmdbId: number,
    seasons: readonly number[],
    regular = false,
  ): Promise<ImportEpisodesResponse> {
    const all: ImportEpisodesResponse = { episodes: [], unread: [], large: [] };
    let left = [...seasons];
    while (left.length > 0) {
      const asked = left.slice(0, IMPORT_SEASONS_PER_READ);
      const answer = await this.whenFree(() => this.api.episodes(tmdbId, asked, regular));
      const wanted = new Set(left);
      all.episodes.push(...answer.episodes.filter((e) => wanted.has(e.seasonNumber)));
      for (const season of answer.unread) {
        const whole = answer.large.includes(season) ? await this.largeSeason(tmdbId, season) : null;
        if (whole) all.episodes.push(...whole);
        else all.unread.push(season);
      }
      const read = new Set([...asked, ...answer.episodes.map((e) => e.seasonNumber)]);
      left = left.filter((number) => !read.has(number));
    }
    return all;
  }

  /** Null when TMDB lacks some of its episodes. */
  private async largeSeason(tmdbId: number, season: number): Promise<ImportEpisode[] | null> {
    const episodes: ImportEpisode[] = [];
    let from: number | null = 1;
    while (from !== null) {
      const first: number = from;
      try {
        const part = await this.whenFree(() => this.api.seasonPart(tmdbId, season, first));
        episodes.push(...part.episodes);
        from = part.next;
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 404) return null;
        throw error;
      }
    }
    return episodes;
  }

  async tvmazeEpisodes(showId: number): Promise<SourceEpisode[]> {
    return (await this.whenFree(() => this.api.tvmazeEpisodes(showId))).episodes;
  }

  private async whenFree<T>(ask: () => Promise<T>): Promise<T> {
    const answer = await retryWhileBusy(
      () =>
        ask().then(
          (value) => ({ value }),
          (error: unknown) => ({ error }),
        ),
      (settled) => 'error' in settled && isBusy(settled.error),
      this.wait,
    );
    if ('error' in answer) throw answer.error;
    return answer.value;
  }
}
