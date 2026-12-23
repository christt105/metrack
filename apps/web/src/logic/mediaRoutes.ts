import type { Collection, MediaType } from '@metrack/domain';
import { COLLECTION_OF_MEDIA_TYPE } from '@metrack/domain';

/** The API collection that holds entities of a media type. */
export function collectionOf(type: MediaType): Collection {
  return COLLECTION_OF_MEDIA_TYPE[type];
}

/** The app route of an entity's page. */
export function detailPath(type: MediaType, id: number): string {
  return `/${collectionOf(type)}/${id}`;
}
