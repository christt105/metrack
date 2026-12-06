import type { WrappedItem } from '@metrack/domain';
import type { Messages } from '../i18n/messages/Messages';

/** An item's title, with its season number for a season. */
export function wrappedItemTitle(item: WrappedItem, messages: Messages): string {
  return item.kind === 'season' && item.seasonNumber !== null
    ? messages.wrapped.seasonTitle(item.title, item.seasonNumber)
    : item.title;
}
