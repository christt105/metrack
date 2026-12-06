import type { WrappedItem } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import { findEntry } from '../findEntry.js';
import { entryPath } from '../sitePaths.js';
import type { WrappedContext } from './WrappedContext.js';

/** An item's title as plain text, with its season number for a season. */
export function wrappedTitleText(item: WrappedItem, context: WrappedContext): string {
  return item.kind === 'season' && item.seasonNumber !== null
    ? context.t.seasonTitle(item.title, item.seasonNumber)
    : item.title;
}

/** The address of an item's public page, or null when the library does not show it. */
export function wrappedItemHref(item: WrappedItem, context: WrappedContext): string | null {
  return findEntry(context.library, item.kind, item.id)
    ? entryPath(context.library.handle, item.kind, item.id)
    : null;
}

/** An item's title, linked to its public page when it has one. */
export function wrappedTitle(item: WrappedItem, context: WrappedContext): string {
  const text = escapeHtml(wrappedTitleText(item, context));
  const href = wrappedItemHref(item, context);
  return href === null ? text : `<a href="${escapeHtml(href)}">${text}</a>`;
}
