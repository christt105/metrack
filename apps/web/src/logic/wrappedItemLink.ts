import type { WrappedItem } from '@metrack/domain';
import { detailPath } from './mediaRoutes';

/** The app route of an item a card names. */
export function wrappedItemLink(item: WrappedItem): string {
  return detailPath(item.kind, item.id);
}
