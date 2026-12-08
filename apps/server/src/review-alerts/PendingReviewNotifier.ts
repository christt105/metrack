import type { ReviewSubject } from '../storage/repositories/ReviewSubject.js';
import { loadPendingTitles } from './loadPendingTitles.js';
import type { PendingReviewNotifierDeps } from './PendingReviewNotifierDeps.js';
import { REVIEW_ALERT_TEXTS } from './REVIEW_ALERT_TEXTS.js';
import { REVIEW_COLLECTIONS } from './REVIEW_COLLECTIONS.js';
import type { ReviewTitle } from './ReviewTitle.js';
import type { ReviewAlertTexts } from './ReviewAlertTexts.js';

/** The most titles one pass tells about one by one; more are summed up in a single notification. */
export const REVIEW_SUMMARY_THRESHOLD = 3;

/** The tag of the summary notification, so a newer summary replaces the previous one. */
export const REVIEW_SUMMARY_TAG = 'review-summary';

/**
 * Tells a user, in their language, which titles were left pending review: one notification per title that opens its
 * review, with a button that publishes it without one, or a single summary that opens the library when there are more
 * than `REVIEW_SUMMARY_THRESHOLD`. Titles no longer pending review are left out, and nothing is sent to a user who
 * turned these notifications off. It never throws: a failure is logged.
 */
export class PendingReviewNotifier {
  constructor(private readonly deps: PendingReviewNotifierDeps) {}

  /** Resolves to the number of notifications sent. */
  async notify(userId: number, subjects: readonly ReviewSubject[]): Promise<number> {
    if (subjects.length === 0) return 0;
    const { settings, scope, titles: sources, notifierFor, logger } = this.deps;
    try {
      const stored = await settings.get(userId);
      if (stored?.reviewAlerts === false) return 0;
      const texts = REVIEW_ALERT_TEXTS[stored?.language ?? 'es'];
      const titles = await scope.run(userId, () => loadPendingTitles(sources, subjects));
      if (titles.length === 0) return 0;
      const notifier = notifierFor(userId);
      if (titles.length > REVIEW_SUMMARY_THRESHOLD) {
        await notifier.notify(texts.summary(titles.length), texts.summaryBody, {
          url: '/',
          tag: REVIEW_SUMMARY_TAG,
        });
        return 1;
      }
      for (const title of titles) {
        await notifier.notify(
          texts.title(nameOf(title, texts)),
          texts.body,
          optionsFor(title, texts),
        );
      }
      return titles.length;
    } catch (error) {
      logger.error(
        `review notification failed for user ${userId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return 0;
    }
  }
}

function nameOf(title: ReviewTitle, texts: ReviewAlertTexts): string {
  return title.season === undefined ? title.name : texts.season(title.name, title.season);
}

function optionsFor(title: ReviewTitle, texts: ReviewAlertTexts) {
  const { type, id } = title.subject;
  const collection = REVIEW_COLLECTIONS[type];
  return {
    url: `/${collection}/${id}/edit?focus=review`,
    tag: `review-${type}-${id}`,
    ...(title.cover === null ? {} : { imageUrl: title.cover }),
    actions: [
      { action: 'publish' as const, title: texts.publish, path: `/api/${collection}/${id}` },
    ],
  };
}
