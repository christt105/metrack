import type { WrappedItem } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import { imageSrc } from '../imageSrc.js';
import type { WrappedContext } from './WrappedContext.js';
import { wrappedItemHref, wrappedTitleText } from './wrappedTitle.js';

function cover(item: WrappedItem, context: WrappedContext, titles: boolean): string {
  const title = wrappedTitleText(item, context);
  const src = imageSrc(item.cover, context.library.handle, 'thumb');
  const picture =
    src === null
      ? `<span class="wc-placeholder">${escapeHtml(title)}</span>`
      : `<img src="${escapeHtml(src)}" alt="${titles ? '' : escapeHtml(title)}" width="342" height="513" loading="lazy" decoding="async">`;
  const caption = titles ? `<span class="wc-caption">${escapeHtml(title)}</span>` : '';
  const href = wrappedItemHref(item, context);
  const inner = `<div class="wc-cover">${picture}</div>${caption}`;
  return `<li class="wc-entry">${href === null ? inner : `<a href="${escapeHtml(href)}">${inner}</a>`}</li>`;
}

/** A grid of covers, with the titles under them when asked. */
export function wrappedCovers(
  items: readonly WrappedItem[],
  context: WrappedContext,
  columns = 3,
  titles = true,
): string {
  return `<ul class="wc-covers wc-cols-${columns}">${items.map((item) => cover(item, context, titles)).join('')}</ul>`;
}
