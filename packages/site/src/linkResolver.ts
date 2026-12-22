import { entryBySlug } from './entryBySlug.js';
import type { Library } from './Library.js';
import { entryPath } from './sitePaths.js';

/** Maps a vault file name to the page of the item that had it, for wikilinks in reviews. */
export function linkResolver(library: Library): (name: string) => string | null {
  const find = entryBySlug(library);
  return (name) => {
    const entry = find(name);
    return entry && entryPath(library.handle, entry.kind, entry.id);
  };
}
