import { markdownText } from '../markdownText.js';
import { shortText } from '../shortText.js';
import { finishedIn } from './finishedIn.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedPeriod } from './WrappedPeriod.js';
import type { WrappedReview } from './WrappedReview.js';

const EXCERPT_LIMIT = 220;

/** The items with a review and a pass finished in the period, one entry each, with the review's length and excerpt. */
export function reviewedIn(facts: WrappedFacts, period: WrappedPeriod): WrappedReview[] {
  const reviews = new Map<string, WrappedReview>();
  for (const pass of [
    ...finishedIn(facts.movies, period),
    ...finishedIn(facts.seasons, period),
    ...finishedIn(facts.games, period),
    ...finishedIn(facts.books, period),
  ]) {
    const text = pass.source.review?.trim() ?? '';
    if (text === '') continue;
    reviews.set(`${pass.item.kind}:${pass.item.id}`, {
      item: pass.item,
      length: text.length,
      excerpt: shortText(markdownText(text), EXCERPT_LIMIT),
    });
  }
  return [...reviews.values()];
}
