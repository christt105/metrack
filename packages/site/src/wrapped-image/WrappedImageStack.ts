import { ellipsize, fitSize, wrapLines } from './fitText.js';
import { WRAPPED_IMAGE_FORMATS } from './WRAPPED_IMAGE_FORMATS.js';
import { WRAPPED_IMAGE_METRICS as METRICS } from './WRAPPED_IMAGE_METRICS.js';
import { WRAPPED_IMAGE_THEME as THEME } from './WRAPPED_IMAGE_THEME.js';
import type { WrappedImageBlock } from './WrappedImageBlock.js';
import type { WrappedImageContent } from './WrappedImageContent.js';
import type { WrappedImageFact } from './WrappedImageFact.js';
import type { WrappedImageFormat } from './WrappedImageFormat.js';
import type { WrappedImageMeasure } from './WrappedImageMeasure.js';
import type { WrappedImageOp } from './WrappedImageOp.js';
import type { WrappedImageTextStyle } from './WrappedImageTextStyle.js';

const PAD = METRICS.pad;
const TILE_GAP = 20;
const COVER_GAP = 14;
const RADIUS = 24;
const SMALL_TEXT_MAX = 1.15;

function style(
  size: number,
  weight: WrappedImageTextStyle['weight'],
  spacing = 0,
): WrappedImageTextStyle {
  return { size, weight, letterSpacing: size * spacing };
}

function baseline(top: number, size: number, lineHeight: number): number {
  return top + ((lineHeight - 1) * size) / 2 + 0.8 * size;
}

function text(
  value: string,
  x: number,
  top: number,
  textStyle: WrappedImageTextStyle,
  lineHeight: number,
  color: string,
  align: 'left' | 'right' = 'left',
): WrappedImageOp {
  return {
    kind: 'text',
    text: value,
    x,
    y: baseline(top, textStyle.size, lineHeight),
    style: textStyle,
    color,
    align,
  };
}

function lines(
  values: string[],
  x: number,
  top: number,
  textStyle: WrappedImageTextStyle,
  lineHeight: number,
  color: string,
): WrappedImageOp[] {
  return values.map((value, index) =>
    text(value, x, top + index * textStyle.size * lineHeight, textStyle, lineHeight, color),
  );
}

function tile(x: number, y: number, width: number, height: number, s: number): WrappedImageOp {
  return {
    kind: 'box',
    x,
    y,
    width,
    height,
    radius: RADIUS * s,
    fill: THEME.surface,
    stroke: THEME.outline,
  };
}

function columnsFor(count: number): number {
  if (count <= 3) return count;
  return count === 4 ? 2 : 3;
}

/** The blocks of the shared image at one scale s, each measured and ready to draw from a top edge. */
export class WrappedImageStack {
  readonly width: number;

  constructor(
    private readonly content: WrappedImageContent,
    private readonly format: WrappedImageFormat,
    private readonly s: number,
    private readonly measure: WrappedImageMeasure,
  ) {
    this.width = WRAPPED_IMAGE_FORMATS[format].width - 2 * PAD;
  }

  blocks(): WrappedImageBlock[] {
    return [
      this.header(),
      this.hours(),
      this.counts(),
      this.facts(),
      this.covers(),
      this.footer(),
    ].filter((block): block is WrappedImageBlock => block !== null);
  }

  private header(): WrappedImageBlock {
    const { s, measure, width } = this;
    const kicker = style(26 * Math.min(s, SMALL_TEXT_MAX), 600, 0.16);
    const title = style(64 * s, 700, -0.01);
    const kickerText = ellipsize(this.content.kicker.toUpperCase(), width, kicker, measure);
    const titleLines = wrapLines(this.content.title, width, 2, title, measure);
    const titleTop = kicker.size * 1.2 + 16 * s;
    return {
      height: titleTop + titleLines.length * title.size * 1.08,
      draw: (top) => [
        text(kickerText, PAD, top, kicker, 1.2, THEME.primary),
        ...lines(titleLines, PAD, top + titleTop, title, 1.08, THEME.onSurface),
      ],
    };
  }

  private hours(): WrappedImageBlock | null {
    const { s, measure, width, content } = this;
    if (content.hours === null) return null;
    const base = style(WRAPPED_IMAGE_FORMATS[this.format].big * s, 700, -0.03);
    const big = style(fitSize(content.hours, width, base, measure, 72 * s), 700, -0.03);
    const line = style(32 * s, 400);
    const lineValues =
      content.hoursLine === null ? [] : wrapLines(content.hoursLine, width, 2, line, measure);
    const lineTop = big.size * 0.92 + 12 * s;
    return {
      height: lineValues.length > 0 ? lineTop + lineValues.length * line.size * 1.3 : lineTop,
      draw: (top) => [
        text(content.hours ?? '', PAD, top, big, 0.92, THEME.onSurface),
        ...lines(lineValues, PAD, top + lineTop, line, 1.3, THEME.muted),
      ],
    };
  }

  private counts(): WrappedImageBlock | null {
    const { s, measure, width, content } = this;
    const count = content.counts.length;
    if (count === 0) return null;
    const columns = columnsFor(count);
    const gap = TILE_GAP * s;
    const tileWidth = (width - (columns - 1) * gap) / columns;
    const padX = 26 * s;
    const padY = 24 * s;
    const inner = tileWidth - 2 * padX;
    const valueBase = style(64 * s, 700, -0.01);
    const label = style(26 * s, 400);
    const tiles = content.counts.map((entry) => ({
      value: entry.value,
      valueStyle: style(fitSize(entry.value, inner, valueBase, measure, 24 * s), 700, -0.01),
      label: wrapLines(entry.label, inner, 2, label, measure),
    }));
    const rows: (typeof tiles)[] = [];
    for (let index = 0; index < tiles.length; index += columns) {
      rows.push(tiles.slice(index, index + columns));
    }
    const heights = rows.map(
      (row) =>
        2 * padY +
        valueBase.size +
        8 * s +
        Math.max(...row.map((entry) => entry.label.length)) * label.size * 1.25,
    );
    return {
      height: heights.reduce((sum, value) => sum + value, 0) + (rows.length - 1) * gap,
      draw: (top) => {
        const ops: WrappedImageOp[] = [];
        let y = top;
        rows.forEach((row, rowIndex) => {
          const height = heights[rowIndex]!;
          row.forEach((entry, index) => {
            const x = PAD + index * (tileWidth + gap);
            ops.push(
              tile(x, y, tileWidth, height, s),
              text(entry.value, x + padX, y + padY, entry.valueStyle, 1, THEME.onSurface),
              ...lines(
                entry.label,
                x + padX,
                y + padY + valueBase.size + 8 * s,
                label,
                1.25,
                THEME.muted,
              ),
            );
          });
          y += height + gap;
        });
        return ops;
      },
    };
  }

  private facts(): WrappedImageBlock | null {
    const { s, measure, width, content } = this;
    if (content.facts.length === 0) return null;
    const gap = TILE_GAP * s;
    const padX = 26 * s;
    const padY = 24 * s;
    const label = style(22 * s, 600, 0.12);
    const value = style(38 * s, 700);
    const rows: WrappedImageFact[][] = [];
    for (let index = 0; index < content.facts.length; index += 2) {
      rows.push(content.facts.slice(index, index + 2));
    }
    const laid = rows.map((row) => {
      const tileWidth = (width - (row.length - 1) * gap) / row.length;
      const inner = tileWidth - 2 * padX;
      const tiles = row.map((fact) => ({
        label: ellipsize(fact.label.toUpperCase(), inner, label, measure),
        value: wrapLines(fact.value, inner, 2, value, measure),
      }));
      const most = Math.max(...tiles.map((entry) => entry.value.length));
      const height = 2 * padY + label.size * 1.25 + 8 * s + most * value.size * 1.12;
      return { tileWidth, tiles, height };
    });
    return {
      height: laid.reduce((sum, row) => sum + row.height, 0) + (laid.length - 1) * gap,
      draw: (top) => {
        const ops: WrappedImageOp[] = [];
        let y = top;
        for (const row of laid) {
          row.tiles.forEach((entry, index) => {
            const x = PAD + index * (row.tileWidth + gap);
            ops.push(
              tile(x, y, row.tileWidth, row.height, s),
              text(entry.label, x + padX, y + padY, label, 1.25, THEME.primary),
              ...lines(
                entry.value,
                x + padX,
                y + padY + label.size * 1.25 + 8 * s,
                value,
                1.12,
                THEME.onSurface,
              ),
            );
          });
          y += row.height + gap;
        }
        return ops;
      },
    };
  }

  private covers(): WrappedImageBlock | null {
    const { s, width, content } = this;
    const count = content.covers.length;
    if (count === 0) return null;
    const gap = COVER_GAP * s;
    const coverWidth = Math.min(
      (width - (count - 1) * gap) / count,
      ((width - 5 * COVER_GAP) / 6) * Math.max(s, 1),
    );
    const coverHeight = coverWidth * 1.5;
    const radius = 12 * s;
    return {
      height: coverHeight,
      draw: (top) =>
        content.covers.flatMap((src, index) => {
          const x = PAD + index * (coverWidth + gap);
          const slot: WrappedImageOp = {
            kind: 'box',
            x,
            y: top,
            width: coverWidth,
            height: coverHeight,
            radius,
            fill: THEME.surface,
            stroke: THEME.outline,
          };
          if (src === null) return [slot];
          return [
            slot,
            {
              kind: 'picture',
              src,
              x,
              y: top,
              width: coverWidth,
              height: coverHeight,
              radius,
              opacity: 1,
            },
          ];
        }),
    };
  }

  private footer(): WrappedImageBlock {
    const { s, measure, width, content } = this;
    const small = Math.min(s, SMALL_TEXT_MAX);
    const address = style(26 * small, 600);
    const period = style(26 * small, 400);
    const gap = 32 * small;
    const periodWidth = measure(content.period, period);
    const addressWidth = content.address === null ? 0 : measure(content.address, address);
    const lineHeight = address.size * 1.3;
    if (content.address === null || addressWidth + gap + periodWidth <= width) {
      return {
        height: lineHeight,
        draw: (top) => [
          ...(content.address === null
            ? []
            : [text(content.address, PAD, top, address, 1.3, THEME.onSurface)]),
          text(
            ellipsize(content.period, width, period, measure),
            PAD + width,
            top,
            period,
            1.3,
            THEME.muted,
            'right',
          ),
        ],
      };
    }
    const addressText = ellipsize(content.address, width, address, measure);
    return {
      height: 2 * lineHeight,
      draw: (top) => [
        text(addressText, PAD, top, address, 1.3, THEME.onSurface),
        text(
          ellipsize(content.period, width, period, measure),
          PAD,
          top + lineHeight,
          period,
          1.3,
          THEME.muted,
        ),
      ],
    };
  }
}
