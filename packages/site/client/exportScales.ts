import type { ScaleChoice } from './ScaleChoice.js';

export const TILE_WIDTH = 300;
export const TILE_HEIGHT = 450;
export const SCALE_STEPS = 150;
const FIXED_SCALES = [2, 1, 0.5];
const BYTES_PER_PIXEL_AT_1X = 1.53;
const BYTES_PER_PIXEL_SLOPE = 0.28;

/** The scale at which the covers of images are stored: their median, on a step of 1/150, at least 1. */
export function sourceScale(sizes: { width: number; height: number }[]): number {
  const scales = sizes
    .filter((size) => size.width > 0 && size.height > 0)
    .map((size) => Math.min(size.width / TILE_WIDTH, size.height / TILE_HEIGHT))
    .sort((a, b) => a - b);
  if (scales.length === 0) return 1;
  const middle = scales.length >> 1;
  const median = scales.length % 2 ? scales[middle]! : (scales[middle - 1]! + scales[middle]!) / 2;
  return Math.max(1, Math.floor(median * SCALE_STEPS + 1e-9) / SCALE_STEPS);
}

/** The original scale first, then the fixed scales below it. */
export function scaleChoices(original: number): ScaleChoice[] {
  const choices: ScaleChoice[] = [{ key: 'original', scale: original, original: true }];
  for (const scale of FIXED_SCALES) {
    if (scale < original) choices.push({ key: String(scale), scale, original: false });
  }
  return choices;
}

export function outputSize(
  scale: number,
  columns: number,
  rows: number,
): { width: number; height: number } {
  return {
    width: Math.round(columns * TILE_WIDTH * scale),
    height: Math.round(rows * TILE_HEIGHT * scale),
  };
}

/** Estimated PNG size: bytes per pixel fall with the log of the scale because upscaled covers are smoother. */
export function estimateBytes(width: number, height: number, scale: number): number {
  const perPixel = BYTES_PER_PIXEL_AT_1X - BYTES_PER_PIXEL_SLOPE * Math.log(scale);
  return width * height * perPixel;
}

export function formatBytes(bytes: number): string {
  const megabytes = bytes / 1_000_000;
  if (megabytes >= 10) return Math.round(megabytes) + ' MB';
  if (megabytes >= 1) return megabytes.toFixed(1) + ' MB';
  return Math.max(1, Math.round(bytes / 1000)) + ' KB';
}
