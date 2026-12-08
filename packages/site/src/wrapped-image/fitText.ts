import type { WrappedImageMeasure } from './WrappedImageMeasure.js';
import type { WrappedImageTextStyle } from './WrappedImageTextStyle.js';

const ELLIPSIS = '…';

/** The text cut so it fits width, ending in an ellipsis when it had to be cut; empty when not even the ellipsis fits. */
export function ellipsize(
  text: string,
  width: number,
  style: WrappedImageTextStyle,
  measure: WrappedImageMeasure,
): string {
  if (measure(text, style) <= width) return text;
  const chars = Array.from(text);
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const candidate = chars.slice(0, middle).join('').trimEnd() + ELLIPSIS;
    if (measure(candidate, style) <= width) low = middle;
    else high = middle - 1;
  }
  const kept = chars.slice(0, low).join('').trimEnd();
  if (kept === '') return measure(ELLIPSIS, style) <= width ? ELLIPSIS : '';
  return kept + ELLIPSIS;
}

/** The text broken into at most maxLines lines of width at word boundaries; a word wider than a line and whatever does not fit the last line end in an ellipsis. */
export function wrapLines(
  text: string,
  width: number,
  maxLines: number,
  style: WrappedImageTextStyle,
  measure: WrappedImageMeasure,
): string[] {
  const words = text.split(/\s+/).filter((word) => word !== '');
  const lines: string[] = [];
  let index = 0;
  while (index < words.length && lines.length < maxLines) {
    if (lines.length === maxLines - 1) {
      lines.push(ellipsize(words.slice(index).join(' '), width, style, measure));
      break;
    }
    let line = words[index]!;
    index++;
    while (index < words.length && measure(line + ' ' + words[index], style) <= width) {
      line = line + ' ' + words[index];
      index++;
    }
    lines.push(ellipsize(line, width, style, measure));
  }
  return lines;
}

/** The largest size up to size at which the text fits width on one line, never below min. */
export function fitSize(
  text: string,
  width: number,
  style: WrappedImageTextStyle,
  measure: WrappedImageMeasure,
  min: number,
): number {
  const measured = measure(text, style);
  if (measured <= width) return style.size;
  return Math.max(min, Math.floor((style.size * width) / measured));
}
