import { readClock } from './readClock.js';
import { RELEASE_RETRY_MINUTES } from './RELEASE_RETRY_MINUTES.js';
import type { ReleaseSubject } from './ReleaseSubject.js';
import { ReleaseTitleChecker } from './ReleaseTitleChecker.js';
import type { ReleaseWatcherDeps } from './ReleaseWatcherDeps.js';
import type { WatchSummary } from './WatchSummary.js';

const MINUTE_MS = 60_000;

/**
 * Looks at every followed series and movie when it is due, creates the seasons a source announces and
 * sends each alert once. How often a title is looked at depends on how close its release is, so a
 * premiere is noticed within minutes instead of a day later. Due times are kept in memory: after a
 * restart every followed title is checked once, which is harmless because alerts are recorded in the database.
 * An alert is recorded only after the notifier delivered it; one that could not be delivered stays
 * pending and the title is checked again like after any other failure.
 */
export class ReleaseWatcher {
  private readonly nextCheck = new Map<string, number>();
  private completed = false;

  constructor(private readonly deps: ReleaseWatcherDeps) {}

  /** Whether a tick has not completed yet or a title is due at `now`, so a tick would do something. */
  hasDue(now: Date = this.now()): boolean {
    if (!this.completed) return true;
    for (const due of this.nextCheck.values()) if (due <= now.getTime()) return true;
    return false;
  }

  /** Checks the titles that are due. */
  async tick(): Promise<WatchSummary> {
    const summary: WatchSummary = { checked: 0, seasonsCreated: 0, alertsSent: 0, failures: 0 };
    const now = this.now();
    const local = readClock(now, this.deps.timeZone);
    if (local.hour < this.deps.notifyFromHour) return summary;

    const checker = new ReleaseTitleChecker(this.deps);
    for (const series of await this.deps.store.followedSeries()) {
      if (series.tmdbId === null) continue;
      const title = { ...series, tmdbId: series.tmdbId };
      await this.check(`series:${series.id}`, now, summary, checker, () =>
        checker.series(title, local.date, now, summary),
      );
    }
    for (const movie of await this.deps.store.followedMovies()) {
      if (movie.tmdbId === null) continue;
      const title = { ...movie, tmdbId: movie.tmdbId };
      await this.check(`movie:${movie.id}`, now, summary, checker, () =>
        checker.movie(title, local.date, now, summary),
      );
    }
    this.completed = true;
    return summary;
  }

  private async check(
    key: string,
    now: Date,
    summary: WatchSummary,
    checker: ReleaseTitleChecker,
    run: () => Promise<ReleaseSubject[]>,
  ): Promise<void> {
    if ((this.nextCheck.get(key) ?? 0) > now.getTime()) return;
    summary.checked += 1;
    try {
      const subjects = await run();
      this.nextCheck.set(key, now.getTime() + checker.nextCheckMinutes(subjects, now) * MINUTE_MS);
    } catch (error) {
      summary.failures += 1;
      this.nextCheck.set(key, now.getTime() + RELEASE_RETRY_MINUTES * MINUTE_MS);
      this.deps.logger.error(
        `release check failed for ${key}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private now(): Date {
    return (this.deps.now ?? (() => new Date()))();
  }
}
