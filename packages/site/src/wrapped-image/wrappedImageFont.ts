import { WRAPPED_IMAGE_THEME } from './WRAPPED_IMAGE_THEME.js';
import type { WrappedImageTextStyle } from './WrappedImageTextStyle.js';

/** The CSS font of a text style, in the font of the public pages. */
export function wrappedImageFont(style: Pick<WrappedImageTextStyle, 'size' | 'weight'>): string {
  return style.weight + ' ' + Math.round(style.size * 100) / 100 + 'px ' + WRAPPED_IMAGE_THEME.font;
}
