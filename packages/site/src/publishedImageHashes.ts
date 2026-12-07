import type { Library } from './Library.js';
import { chosenImageHashes } from './chosenImageHashes.js';
import { mentionedImageHashes } from './mentionedImageHashes.js';

/** Hashes of the stored images the user's public pages show: covers, banners, the avatar and images embedded in shown reviews and the about text. */
export function publishedImageHashes(library: Library): Set<string> {
  return new Set([...chosenImageHashes(library), ...mentionedImageHashes(library)]);
}
