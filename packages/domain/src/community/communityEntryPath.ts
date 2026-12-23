import type { MediaType } from '../MediaType.js';
import { COLLECTION_OF_MEDIA_TYPE } from '../api/COLLECTION_OF_MEDIA_TYPE.js';

/** The app page of an entry of someone's library. */
export function communityEntryPath(handle: string, kind: MediaType, id: number): string {
  return `/people/${handle}/${COLLECTION_OF_MEDIA_TYPE[kind]}/${id}`;
}
