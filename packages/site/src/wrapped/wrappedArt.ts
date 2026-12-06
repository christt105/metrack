import type { WrappedItem } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import { imageSrc } from '../imageSrc.js';
import type { WrappedContext } from './WrappedContext.js';

/** The wide art of an item for a card background: its banner, else its cover; null when it has neither. */
export function wrappedArtSrc(
  item: WrappedItem | undefined,
  context: WrappedContext,
  origin = '',
): string | null {
  if (item === undefined) return null;
  const { handle } = context.library;
  return (
    imageSrc(item.banner, handle, 'banner', origin) ?? imageSrc(item.cover, handle, 'cover', origin)
  );
}

/** The darkened picture behind a card. */
export function wrappedBackdrop(src: string | null): string {
  return src === null
    ? ''
    : `<div class="wc-art" aria-hidden="true"><img src="${escapeHtml(src)}" alt="" loading="lazy" decoding="async"></div>`;
}
