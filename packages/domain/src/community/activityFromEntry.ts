import type { Tracking } from '../Tracking.js';
import { isPublished } from '../publicPage/isPublished.js';
import type { ActivityChange } from './ActivityChange.js';
import { ACTIVITY_WINDOW_DAYS, shiftDay } from './communityDays.js';

type Entry = Partial<Pick<Tracking, 'finishedAt' | 'rewatches' | 'review' | 'pendingReview'>>;

function finishes(entry: Entry): Set<string> {
  const viewings = entry.rewatches ?? [];
  return new Set(
    [entry.finishedAt, ...viewings.map((viewing) => viewing.finishedAt)].filter(
      (day): day is string => !!day,
    ),
  );
}

export function activityFromEntry(
  before: Entry | undefined,
  after: Entry,
  today: string,
  windowDays = ACTIVITY_WINDOW_DAYS,
): ActivityChange[] {
  const previous = finishes(before ?? {});
  const current = finishes(after);
  const firstDay = shiftDay(today, 1 - windowDays);
  const lastDay = shiftDay(today, 1);
  const value = { episodeCount: 0, episodes: [] };
  const changes: ActivityChange[] = [];
  for (const day of previous) {
    if (!current.has(day)) changes.push({ kind: 'finished', day, value: null });
  }
  for (const day of current) {
    if (day >= firstDay && day <= lastDay && !previous.has(day)) {
      changes.push({ kind: 'finished', day, value });
    }
  }
  const hadReview = !!before?.review?.trim();
  const hasReview = !!after.review?.trim();
  if (hadReview && !hasReview) changes.push({ kind: 'reviewed', day: null, value: null });
  if (
    hasReview &&
    isPublished({ pendingReview: after.pendingReview ?? false }) &&
    (!hadReview || before?.pendingReview)
  ) {
    changes.push({ kind: 'reviewed', day: today, value });
  }
  return changes;
}
