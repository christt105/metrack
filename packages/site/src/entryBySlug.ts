import { allEntries } from './allEntries.js';
import type { Library } from './Library.js';
import type { PublicEntry } from './PublicEntry.js';

/** Finds the item that had a vault file name, for wikilinks in reviews. */
export function entryBySlug(library: Library): (name: string) => PublicEntry | null {
  const byName = new Map<string, PublicEntry>();
  for (const entry of allEntries(library)) {
    if (entry.slug !== null && !byName.has(entry.slug)) byName.set(entry.slug, entry);
  }
  return (name) => byName.get(name) ?? null;
}
