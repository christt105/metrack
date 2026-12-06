import type { Library } from './Library.js';
import { allEntries } from './allEntries.js';
import { imageHashesIn } from './markdown/imageHashesIn.js';

/** Hashes of the stored images that the shown reviews and the about text embed, whoever owns them. */
export function mentionedImageHashes(library: Library): Set<string> {
  const hashes = new Set<string>();
  for (const entry of allEntries(library)) {
    if (entry.review !== null) {
      for (const hash of imageHashesIn(entry.review)) hashes.add(hash);
    }
  }
  const { about } = library.profile;
  if (about !== null) {
    for (const hash of imageHashesIn(about)) hashes.add(hash);
  }
  return hashes;
}
