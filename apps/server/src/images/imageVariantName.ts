import type { ImageVariantWidth } from '@metrack/domain';

const VARIANT_FILE = /^[0-9a-f]{64}\.w\d+\.webp$/;

/** The file name of the WebP variant of an image: `<hash>.w<width>.webp`, next to the original. */
export function imageVariantName(hash: string, width: ImageVariantWidth): string {
  return `${hash}.w${width}.webp`;
}

/** Whether a file name is the name of a variant. */
export function isImageVariantName(name: string): boolean {
  return VARIANT_FILE.test(name);
}
