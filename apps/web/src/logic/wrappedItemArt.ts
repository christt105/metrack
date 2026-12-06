import { sizedImageUrl } from '@metrack/domain';
import type { WrappedItem } from '@metrack/domain';

/** The wide art of an item for a card background: its banner, else its cover; `null` when it has neither. */
export function wrappedItemArt(item: WrappedItem): string | null {
  if (item.banner) return sizedImageUrl(item.banner, 'banner');
  return item.cover ? sizedImageUrl(item.cover, 'cover') : null;
}
