import assert from 'node:assert/strict';
import { log } from 'node:console';
import sharp from 'sharp';
import { PreviewRenderer } from '../dist/site/PreviewRenderer.js';

const png = await new PreviewRenderer().render(null, async () => null);
const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
let left = info.width;
let right = -1;
for (let y = 235; y < 335; y += 1) {
  for (let x = 80; x < info.width; x += 1) {
    const index = (y * info.width + x) * info.channels;
    if (data[index] > 150 && data[index + 1] > 150 && data[index + 2] > 150) {
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  }
}
const width = right - left + 1;
assert.ok(
  Math.abs(width - 574) <= 5,
  `Expected Host Grotesk title ink to be 574 px wide, measured ${width} px`,
);
log(`Host Grotesk title ink measures ${width} px`);
