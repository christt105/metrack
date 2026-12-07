import {
  checkIntervalMinutes,
  planMovieDateAlerts,
  planReleaseAlerts,
  type AlertCandidate,
  type AlertKey,
  type MovieDateState,
  type AlertSubjectType,
} from '@metrack/domain';
import { readClock } from './readClock.js';
import { releaseAlertText, releaseDateAlertText } from './releaseAlertText.js';
import type { FollowedTitle } from './FollowedTitle.js';
import type { ReleaseWatcherDeps } from './ReleaseWatcherDeps.js';
import type { WatchSummary } from './WatchSummary.js';

const MINUTE_MS = 60_000;
const RETRY_MINUTES = 30;

interface Subject {
  candidate: AlertCandidate;
  title: string;
}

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

    for (const series of await this.deps.store.followedSeries()) {
      if (series.tmdbId === null) continue;
      await this.check(`series:${series.id}`, now, summary, async () => {
        const own = series.tmdbEpisodeGroup ?? null;
        let subjects: Subject[] = [];
        for (const episodeGroup of await this.deps.store.orderings(series)) {
          const release = await this.deps.source.series(series.tmdbId as number, episodeGroup);
          const isOwn = episodeGroup === own;
          const reconciled = await this.deps.store.reconcileSeasons(
            series.id,
            release,
            local.date,
            { episodeGroup, updatesNextEpisode: isOwn },
          );
          summary.seasonsCreated += reconciled.filter((r) => r.created).length;
          if (!isOwn) continue;
          subjects = reconciled.map<Subject>((r) => ({
            title: `${series.title}, season ${r.season.number}`,
            candidate: {
              subjectType: 'season',
              subjectId: r.season.id,
              releaseDate: r.airDate,
              flatrateEs: release.flatrateEs,
            },
          }));
          await this.dispatch(subjects, release.posterUrl, local.date, now, summary);
        }
        return subjects;
      });
    }
    for (const movie of await this.deps.store.followedMovies()) {
      if (movie.tmdbId === null) continue;
      await this.check(`movie:${movie.id}`, now, summary, async () => {
        const release = await this.deps.source.movie(movie.tmdbId as number);
        const dates = await this.deps.store.observeMovieDates(
          movie.id,
          { officialDate: release.officialDate, spainDate: release.spainDate },
          now.toISOString(),
        );
        await this.dispatchDates(movie, dates, release.posterUrl, now, summary);
        const subjects: Subject[] = [
          {
            title: movie.title,
            candidate: {
              subjectType: 'movie',
              subjectId: movie.id,
              releaseDate: release.releaseDate,
              flatrateEs: release.flatrateEs,
              estimated: release.officialDate === null,
            },
          },
        ];
        await this.dispatch(subjects, release.posterUrl, local.date, now, summary);
        return subjects;
      });
    }
    this.completed = true;
    return summary;
  }

  private async check(
    key: string,
    now: Date,
    summary: WatchSummary,
    run: () => Promise<Subject[]>,
  ): Promise<void> {
    if ((this.nextCheck.get(key) ?? 0) > now.getTime()) return;
    summary.checked += 1;
    try {
      const subjects = await run();
      const today = readClock(now, this.deps.timeZone).date;
      const minutes = Math.min(
        ...subjects.map((s) =>
          checkIntervalMinutes(s.candidate.subjectType, s.candidate.releaseDate, today),
        ),
        checkIntervalMinutes('season', null, today),
      );
      this.nextCheck.set(key, now.getTime() + minutes * MINUTE_MS);
    } catch (error) {
      summary.failures += 1;
      this.nextCheck.set(key, now.getTime() + RETRY_MINUTES * MINUTE_MS);
      this.deps.logger.error(
        `release check failed for ${key}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async dispatch(
    subjects: readonly Subject[],
    posterUrl: string | null,
    today: string,
    now: Date,
    summary: WatchSummary,
  ): Promise<void> {
    const sent = await this.deps.store.sentAlerts(subjects.map((s) => s.candidate));
    const due = planReleaseAlerts(
      subjects.map((s) => s.candidate),
      sent,
      today,
    );
    let undelivered = 0;
    for (const key of due) {
      const subject = subjects.find((s) => sameSubject(s.candidate, key));
      if (!subject) continue;
      const message = releaseAlertText(key.kind, subject.candidate.releaseDate ?? today);
      const delivered = await this.deps.notifier.notify(subject.title, message, {
        priority: 'default',
        url: `/${key.subjectType === 'movie' ? 'movies' : 'seasons'}/${key.subjectId}`,
        tag: `${key.subjectType}-${key.subjectId}-${key.kind}`,
        ...(posterUrl === null ? {} : { imageUrl: posterUrl }),
      });
      if (!delivered) {
        undelivered += 1;
        continue;
      }
      await this.deps.store.recordAlert({
        ...key,
        title: subject.title,
        message,
        sentAt: now.toISOString(),
      });
      summary.alertsSent += 1;
    }
    if (undelivered > 0) {
      throw new Error(`${undelivered} alert(s) could not be delivered`);
    }
  }

  private async dispatchDates(
    movie: FollowedTitle,
    dates: MovieDateState,
    posterUrl: string | null,
    now: Date,
    summary: WatchSummary,
  ): Promise<void> {
    const due = planMovieDateAlerts(
      movie.id,
      dates,
      await this.deps.store.sentDateAlerts(movie.id),
      now.toISOString(),
    );
    let undelivered = 0;
    for (const key of due) {
      const message = releaseDateAlertText(key.kind, key.releaseDate);
      const delivered = await this.deps.notifier.notify(movie.title, message, {
        priority: 'default',
        url: `/movies/${movie.id}`,
        tag: `movie-${movie.id}-${key.kind}-${key.releaseDate}`,
        ...(posterUrl === null ? {} : { imageUrl: posterUrl }),
      });
      if (!delivered) {
        undelivered += 1;
        continue;
      }
      await this.deps.store.recordDateAlert({
        ...key,
        title: movie.title,
        message,
        sentAt: now.toISOString(),
      });
      summary.alertsSent += 1;
    }
    if (undelivered > 0) {
      throw new Error(`${undelivered} date alert(s) could not be delivered`);
    }
  }

  private now(): Date {
    return (this.deps.now ?? (() => new Date()))();
  }
}

function sameSubject(
  candidate: { subjectType: AlertSubjectType; subjectId: number },
  key: AlertKey,
): boolean {
  return candidate.subjectType === key.subjectType && candidate.subjectId === key.subjectId;
}
