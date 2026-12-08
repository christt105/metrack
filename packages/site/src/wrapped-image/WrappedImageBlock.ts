import type { WrappedImageOp } from './WrappedImageOp.js';

/** One stacked part of the shared image: its height and the steps that draw it from a top edge. */
export interface WrappedImageBlock {
  height: number;
  draw: (top: number) => WrappedImageOp[];
}
