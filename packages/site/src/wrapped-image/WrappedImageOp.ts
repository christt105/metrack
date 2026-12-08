import type { WrappedImageTextStyle } from './WrappedImageTextStyle.js';

/**
 * One drawing step of the shared image, in pixels. fill paints the whole image; picture draws a loaded image cropped to cover its box, nothing when it did not load; fade paints a vertical gradient from from at the top to to at stop (0 to 1) of its height; box is a rounded tile; text is one line set on its baseline.
 */
export type WrappedImageOp =
  | { kind: 'fill'; color: string }
  | {
      kind: 'picture';
      src: string;
      x: number;
      y: number;
      width: number;
      height: number;
      radius: number;
      opacity: number;
    }
  | {
      kind: 'fade';
      x: number;
      y: number;
      width: number;
      height: number;
      from: string;
      to: string;
      stop: number;
    }
  | {
      kind: 'box';
      x: number;
      y: number;
      width: number;
      height: number;
      radius: number;
      fill: string;
      stroke: string;
    }
  | {
      kind: 'text';
      text: string;
      x: number;
      y: number;
      style: WrappedImageTextStyle;
      color: string;
      align: 'left' | 'right';
    };
