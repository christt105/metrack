import { WRAPPED_IMAGE_FORMATS } from './WRAPPED_IMAGE_FORMATS.js';
import { WRAPPED_IMAGE_METRICS as METRICS } from './WRAPPED_IMAGE_METRICS.js';
import { WRAPPED_IMAGE_THEME as THEME } from './WRAPPED_IMAGE_THEME.js';
import type { WrappedImageBlock } from './WrappedImageBlock.js';
import type { WrappedImageContent } from './WrappedImageContent.js';
import type { WrappedImageFormat } from './WrappedImageFormat.js';
import type { WrappedImageLayout } from './WrappedImageLayout.js';
import type { WrappedImageMeasure } from './WrappedImageMeasure.js';
import type { WrappedImageOp } from './WrappedImageOp.js';
import { WrappedImageStack } from './WrappedImageStack.js';

const PAD = METRICS.pad;
const GAP = METRICS.gap;
const MAX_SCALE = 1.5;
const STEP = 0.05;

const REDUCTIONS: ((content: WrappedImageContent) => WrappedImageContent)[] = [
  (c) => ({ ...c, facts: c.facts.slice(0, 2) }),
  (c) => ({ ...c, counts: c.counts.slice(0, 3) }),
  (c) => ({ ...c, hoursLine: null }),
  (c) => ({ ...c, facts: c.facts.slice(0, 1) }),
  (c) => ({ ...c, covers: [] }),
  (c) => ({ ...c, facts: [] }),
  (c) => ({ ...c, counts: [] }),
];

function backdrop(content: WrappedImageContent, format: WrappedImageFormat): WrappedImageOp[] {
  const { width, banner } = WRAPPED_IMAGE_FORMATS[format];
  const box = { x: 0, y: 0, width, height: banner };
  if (content.banner === null) {
    return [{ kind: 'fade', ...box, from: THEME.glow, to: THEME.bg, stop: 1 }];
  }
  return [
    { kind: 'picture', src: content.banner, ...box, radius: 0, opacity: 0.55 },
    { kind: 'fade', ...box, from: THEME.shade, to: THEME.bg, stop: 0.95 },
  ];
}

function naturalHeight(blocks: WrappedImageBlock[], s: number): number {
  return blocks.reduce((sum, block) => sum + block.height, 0) + (blocks.length - 1) * GAP * s;
}

function place(blocks: WrappedImageBlock[], s: number, room: number): WrappedImageOp[] {
  const gaps = blocks.length - 1;
  const base = GAP * s;
  let spare = Math.max(0, room - naturalHeight(blocks, s));
  const extra: number[] = Array.from({ length: gaps }, () => 0);
  const inner = gaps - 1;
  if (inner > 0) {
    const weights = Array.from({ length: inner }, (_, index) => (index === 0 ? 2 : 1));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const share = spare / (total + 1);
    weights.forEach((weight, index) => {
      extra[index] = Math.min(share * weight, base * 2 * weight);
    });
    spare -= extra.reduce((sum, value) => sum + value, 0);
  }
  if (gaps > 0) extra[gaps - 1] = (extra[gaps - 1] ?? 0) + spare;
  const ops: WrappedImageOp[] = [];
  let top = PAD;
  blocks.forEach((block, index) => {
    ops.push(...block.draw(top));
    top += block.height + base + (extra[index] ?? 0);
  });
  return ops;
}

/**
 * Lays out the shared image of a summary in a format: the kicker and title, the hours, the counts, the facts, the covers and the footer, stacked from the top with the footer at the bottom. It keeps everything at the largest scale that fits; when nothing fits even at the smallest scale it drops, in order, facts past the second, counts past the third, the line under the hours, the second fact, the covers, the facts and the counts. Text is wrapped and cut to fit with measure.
 */
export function layoutWrappedImage(
  content: WrappedImageContent,
  format: WrappedImageFormat,
  measure: WrappedImageMeasure,
): WrappedImageLayout {
  const { width, height, minScale } = WRAPPED_IMAGE_FORMATS[format];
  const room = height - 2 * PAD;
  const variants = [content];
  for (const reduce of REDUCTIONS) variants.push(reduce(variants[variants.length - 1]!));
  const scales: number[] = [];
  for (let s = MAX_SCALE; s >= minScale - 1e-9; s -= STEP) scales.push(Math.round(s * 100) / 100);
  let chosen: { blocks: WrappedImageBlock[]; s: number } | null = null;
  for (const variant of variants) {
    for (const s of scales) {
      const blocks = new WrappedImageStack(variant, format, s, measure).blocks();
      if (naturalHeight(blocks, s) <= room) {
        chosen = { blocks, s };
        break;
      }
    }
    if (chosen !== null) break;
  }
  if (chosen === null) {
    chosen = {
      blocks: new WrappedImageStack(
        variants[variants.length - 1]!,
        format,
        minScale,
        measure,
      ).blocks(),
      s: minScale,
    };
  }
  return {
    width,
    height,
    ops: [
      { kind: 'fill', color: THEME.bg },
      ...backdrop(content, format),
      ...place(chosen.blocks, chosen.s, room),
    ],
  };
}
