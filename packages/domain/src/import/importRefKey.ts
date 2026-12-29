import type { ImportRef } from './ImportRef.js';

/** The text form of a reference, `movie:imdb:tt0000001`, which the API takes and answers. */
export function importRefKey(ref: ImportRef): string {
  return `${ref.kind}:${ref.source}:${ref.id}`;
}
