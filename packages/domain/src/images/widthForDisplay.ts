import type { ImageDisplay } from './ImageDisplay.js';
import type { ImageVariantWidth } from './ImageVariantWidth.js';

const WIDTHS: Record<ImageDisplay, ImageVariantWidth> = { thumb: 342, cover: 780, banner: 1280 };

/** The width of the stored variant that fits a display. */
export function widthForDisplay(display: ImageDisplay): ImageVariantWidth {
  return WIDTHS[display];
}
