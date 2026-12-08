import type { WrappedImageTextStyle } from './WrappedImageTextStyle.js';

/** The width in pixels of a text set in a style, as the canvas measures it. */
export type WrappedImageMeasure = (text: string, style: WrappedImageTextStyle) => number;
