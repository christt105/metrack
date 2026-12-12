import { MEDIA_TYPE_OF_COLLECTION, viewingMediumOf } from '@metrack/domain';
import type { Collection, ViewingMedium } from '@metrack/domain';

/** Whether the items of a collection are watched, played or read. */
export function viewingMediumOfCollection(collection: Collection): ViewingMedium {
  return viewingMediumOf(MEDIA_TYPE_OF_COLLECTION[collection]);
}
