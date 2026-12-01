import type { ImageVariantWidth } from '@metrack/domain';
import { openSharpInput } from './openSharpInput.js';

export const VARIANT_QUALITY = 80;

/** Re-encodes an image as WebP no wider than `width`, applying its EXIF orientation and never enlarging it. */
export async function encodeImageVariant(
  bytes: Uint8Array,
  width: ImageVariantWidth,
): Promise<Uint8Array> {
  const output = await openSharpInput(bytes)
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: VARIANT_QUALITY })
    .toBuffer();
  return new Uint8Array(output.buffer, output.byteOffset, output.byteLength);
}
