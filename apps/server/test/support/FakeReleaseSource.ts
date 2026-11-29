import type { MovieRelease } from '../../src/alerts/MovieRelease.js';
import type { ReleaseSource } from '../../src/alerts/ReleaseSource.js';
import type { SeriesRelease } from '../../src/alerts/SeriesRelease.js';

/** A release source that answers from tables the test edits. Unknown ids reject like a provider failure. */
export class FakeReleaseSource implements ReleaseSource {
  readonly seriesById = new Map<number, SeriesRelease>();
  /** Releases that answer for one episode group, keyed `${tmdbId}:${group}`, before `seriesById`. */
  readonly seriesByGroup = new Map<string, SeriesRelease>();
  readonly moviesById = new Map<number, MovieRelease>();
  calls: string[] = [];
  /** The episode group each series lookup asked for, in order. */
  groups: (string | null)[] = [];

  async series(tmdbId: number, episodeGroup: string | null = null): Promise<SeriesRelease> {
    this.calls.push(`series:${tmdbId}`);
    this.groups.push(episodeGroup);
    const release =
      this.seriesByGroup.get(`${tmdbId}:${episodeGroup ?? ''}`) ?? this.seriesById.get(tmdbId);
    if (!release) throw new Error(`no series ${tmdbId}`);
    return release;
  }

  async movie(tmdbId: number): Promise<MovieRelease> {
    this.calls.push(`movie:${tmdbId}`);
    const release = this.moviesById.get(tmdbId);
    if (!release) throw new Error(`no movie ${tmdbId}`);
    return release;
  }
}
