import type { Library } from './Library.js';
import { allEntries } from './allEntries.js';
import { ownImageHash } from './imageSrc.js';

/** Hashes of the stored images the user picked for the shown covers and banners and for the avatar. */
export function chosenImageHashes(library: Library): Set<string> {
  const hashes = new Set<string>();
  for (const entry of allEntries(library)) {
    for (const ref of [entry.cover, entry.banner]) {
      const hash = ref === null ? null : ownImageHash(ref);
      if (hash !== null) hashes.add(hash);
    }
  }
  const { avatar } = library.profile;
  const avatarHash = avatar === null ? null : ownImageHash(avatar);
  if (avatarHash !== null) hashes.add(avatarHash);
  return hashes;
}
