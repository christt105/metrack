import type { WrappedImageOp } from './WrappedImageOp.js';

/** The shared image laid out: its size and the steps that draw it, in order. */
export interface WrappedImageLayout {
  width: number;
  height: number;
  ops: WrappedImageOp[];
}
