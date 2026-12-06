import { escapeHtml } from '@metrack/export';
import { icon } from '../icon.js';
import type { WrappedContext } from './WrappedContext.js';
import { ratingClass, ratingTheme } from '../ratingTheme.js';

/** A rating as its coloured icon with the level's name. */
export function wrappedRating(rating: number, context: WrappedContext, size: number): string {
  const theme = ratingTheme(rating, context.library.messages);
  return `<span class="rating-text ${ratingClass(rating)} wc-rating">${icon(theme.icon, size)}<span>${escapeHtml(theme.label)}</span></span>`;
}
