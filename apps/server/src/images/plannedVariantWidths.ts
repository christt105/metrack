import { IMAGE_VARIANT_WIDTHS, type ImageVariantWidth } from '@metrack/domain';
import type { StoredImage } from './StoredImage.js';

/**
 * The widths an image gets variants for: every width below the image's own, and, for an image that is not
 * WebP already, the widths at or above it too (at its own size, so the WebP copy still replaces a heavy PNG or
 * JPEG). A WebP at most as wide as a width is served as it is.
 */
export function plannedVariantWidths(image: StoredImage): ImageVariantWidth[] {
  const recompress = image.mimeType !== 'image/webp';
  return IMAGE_VARIANT_WIDTHS.filter((width) => width < image.width || recompress);
}
