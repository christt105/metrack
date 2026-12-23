import { MEDIA_TYPES, type MediaType } from '@metrack/domain';
import { ApiError } from './ApiError.js';

/** The title a path names, or a 404 when the collection or the id is not one. `nameOf` gives how the path names a type. */
export function titleOf(
  { collection, id }: { collection: string; id: string },
  nameOf: (type: MediaType) => string,
): { collection: MediaType; itemId: number } {
  const type = MEDIA_TYPES.find((candidate) => nameOf(candidate) === collection);
  const itemId = /^[1-9]\d*$/.test(id) ? Number(id) : 0;
  if (!type || !Number.isSafeInteger(itemId) || itemId === 0) throw ApiError.notFound();
  return { collection: type, itemId };
}
