import type { DueRelease } from '../storage/repositories/DueRelease.js';
import { RELEASE_RETRY_MINUTES } from './RELEASE_RETRY_MINUTES.js';
import { readClock } from './readClock.js';
import type { ReleaseTitleChecker } from './ReleaseTitleChecker.js';
import type { ScheduledReleaseChecksDeps } from './ScheduledReleaseChecksDeps.js';
import type { WatchSummary } from './WatchSummary.js';

const MINUTE_MS = 60_000;

/**
 * Release checks for a runtime that keeps nothing between passes: each pass takes the titles that are due
 * from the database, never checked first and then the most overdue, at most one batch, reads what they need
 * once per user, checks each as its user and stores when it is due next, all the writes in one go at the end.
 * Intervals, retries and the quiet hours are those of the home watcher.
 */
export class ScheduledReleaseChecks {
  constructor(private readonly deps: ScheduledReleaseChecksDeps) {}

  async run(now: Date): Promise<WatchSummary> {
    const summary: WatchSummary = { checked: 0, seasonsCreated: 0, alertsSent: 0, failures: 0 };
    const local = readClock(now, this.deps.timeZone);
    if (local.hour < this.deps.notifyFromHour) return summary;

    const writes = this.deps.newWrites();
    for (const [userId, titles] of byUser(
      await this.deps.checks.due(now.toISOString(), this.deps.batchSize),
    )) {
      summary.checked += titles.length;
      let checker: ReleaseTitleChecker | undefined;
      try {
        checker = await this.deps.checkerFor(
          userId,
          titles.filter((t) => t.subjectType === 'series').map((t) => t.subjectId),
          writes,
        );
      } catch (error) {
        this.deps.logger.error(
          `release checks of user ${userId} failed to start: ${message(error)}`,
        );
        summary.failures += titles.length;
      }
      for (const due of titles) {
        const minutes = checker
          ? await this.check(checker, due, local.date, now, summary)
          : RELEASE_RETRY_MINUTES;
        await writes.schedule(
          due.userId,
          due.subjectType,
          due.subjectId,
          new Date(now.getTime() + minutes * MINUTE_MS).toISOString(),
        );
      }
    }
    try {
      await writes.flush();
    } catch (error) {
      this.deps.logger.error(`storing the release checks failed: ${message(error)}`);
    }
    return summary;
  }

  private async check(
    checker: ReleaseTitleChecker,
    due: DueRelease,
    today: string,
    now: Date,
    summary: WatchSummary,
  ): Promise<number> {
    try {
      return await this.deps.scope.run(due.userId, async () => {
        const title = {
          id: due.subjectId,
          tmdbId: due.tmdbId,
          title: due.title,
          tmdbEpisodeGroup: due.episodeGroup,
        };
        const subjects =
          due.subjectType === 'series'
            ? await checker.series(title, today, now, summary)
            : await checker.movie(title, today, now, summary);
        return checker.nextCheckMinutes(subjects, now);
      });
    } catch (error) {
      summary.failures += 1;
      this.deps.logger.error(
        `release check failed for ${due.subjectType}:${due.subjectId} of user ${due.userId}: ${message(error)}`,
      );
      return RELEASE_RETRY_MINUTES;
    }
  }
}

function byUser(due: readonly DueRelease[]): Map<number, DueRelease[]> {
  const groups = new Map<number, DueRelease[]>();
  for (const title of due) groups.set(title.userId, [...(groups.get(title.userId) ?? []), title]);
  return groups;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
