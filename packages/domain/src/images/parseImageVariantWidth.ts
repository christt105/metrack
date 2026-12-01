import { IMAGE_VARIANT_WIDTHS } from './IMAGE_VARIANT_WIDTHS.js';
import type { ImageVariantWidth } from './ImageVariantWidth.js';

/** The variant width a query value names, or undefined when it is not one of `IMAGE_VARIANT_WIDTHS`. */
export function parseImageVariantWidth(value: string): ImageVariantWidth | undefined {
  return IMAGE_VARIANT_WIDTHS.find((width) => String(width) === value);
}
