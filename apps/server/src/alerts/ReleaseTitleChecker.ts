import {
  checkIntervalMinutes,
  planReleaseAlerts,
  type AlertKey,
  type AlertSubjectType,
} from '@metrack/domain';
import type { FollowedTitle } from './FollowedTitle.js';
import { readClock } from './readClock.js';
import { releaseAlertText } from './releaseAlertText.js';
import type { ReleaseSubject } from './ReleaseSubject.js';
import type { ReleaseTitleCheckerDeps } from './ReleaseTitleCheckerDeps.js';
import type { WatchSummary } from './WatchSummary.js';

/**
 * The work of looking at one followed title: ask the source, create the seasons it announces and send each
 * alert once, recording it only after the notifier delivered it. Whoever calls it decides when a title is due
 * and what to do when it throws, which is also what it does when an alert could not be delivered.
 */
export class ReleaseTitleChecker {
  constructor(private readonly deps: ReleaseTitleCheckerDeps) {}

  async series(
    series: FollowedTitle & { tmdbId: number },
    today: string,
    now: Date,
    summary: WatchSummary,
  ): Promise<ReleaseSubject[]> {
    const { store, source } = this.deps;
    const own = series.tmdbEpisodeGroup ?? null;
    let subjects: ReleaseSubject[] = [];
    for (const episodeGroup of await store.orderings(series)) {
      const release = await source.series(series.tmdbId, episodeGroup);
      const isOwn = episodeGroup === own;
      const reconciled = await store.reconcileSeasons(series.id, release, today, {
        episodeGroup,
        updatesNextEpisode: isOwn,
      });
      summary.seasonsCreated += reconciled.filter((r) => r.created).length;
      if (!isOwn) continue;
      subjects = reconciled.map<ReleaseSubject>((r) => ({
        title: `${series.title}, season ${r.season.number}`,
        candidate: {
          subjectType: 'season',
          subjectId: r.season.id,
          releaseDate: r.airDate,
          flatrateEs: release.flatrateEs,
        },
      }));
      await this.dispatch(subjects, release.posterUrl, today, now, summary);
    }
    return subjects;
  }

  async movie(
    movie: FollowedTitle & { tmdbId: number },
    today: string,
    now: Date,
    summary: WatchSummary,
  ): Promise<ReleaseSubject[]> {
    const release = await this.deps.source.movie(movie.tmdbId);
    const subjects: ReleaseSubject[] = [
      {
        title: movie.title,
        candidate: {
          subjectType: 'movie',
          subjectId: movie.id,
          releaseDate: release.releaseDate,
          flatrateEs: release.flatrateEs,
        },
      },
    ];
    await this.dispatch(subjects, release.posterUrl, today, now, summary);
    return subjects;
  }

  /** Minutes until the title should be looked at again, given what its last check found. */
  nextCheckMinutes(subjects: readonly ReleaseSubject[], now: Date): number {
    const today = readClock(now, this.deps.timeZone).date;
    return Math.min(
      ...subjects.map((s) =>
        checkIntervalMinutes(s.candidate.subjectType, s.candidate.releaseDate, today),
      ),
      checkIntervalMinutes('season', null, today),
    );
  }

  private async dispatch(
    subjects: readonly ReleaseSubject[],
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
        tags: [key.kind === 'available_es' ? 'tv' : 'calendar'],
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
}

function sameSubject(
  candidate: { subjectType: AlertSubjectType; subjectId: number },
  key: AlertKey,
): boolean {
  return candidate.subjectType === key.subjectType && candidate.subjectId === key.subjectId;
}
