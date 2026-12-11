import { MEDIA_TYPE_OF_COLLECTION, type Collection } from '@metrack/domain';

/** The public address of one item of a user's library, on the address the app is served from. */
export function publicEntryUrl(
  origin: string,
  handle: string,
  collection: Collection,
  id: number,
): string {
  return `${origin}/u/${handle}/${MEDIA_TYPE_OF_COLLECTION[collection]}/${id}`;
}
