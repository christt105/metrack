import type { ImportRef } from './ImportRef.js';

/** Reads a key made by `importRefKey`; null when it is anything else, a TVmaze movie included. */
export function parseImportRefKey(key: string): ImportRef | null {
  const imdb = /^(movie|series):imdb:(tt\d{1,10})$/.exec(key);
  if (imdb) return { kind: imdb[1] as ImportRef['kind'], source: 'imdb', id: imdb[2] as string };
  const tvmaze = /^series:tvmaze:([1-9]\d{0,8})$/.exec(key);
  return tvmaze ? { kind: 'series', source: 'tvmaze', id: tvmaze[1] as string } : null;
}
