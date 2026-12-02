const NONE = 0;
const SUB = 1;
const UP = 2;
const PAETH = 4;
const BYTES_PER_PIXEL = 3;

function cost(bytes: Uint8Array, from: number): number {
  let sum = 0;
  for (let i = from; i < bytes.length; i++) {
    const value = bytes[i]!;
    sum += value < 128 ? value : 256 - value;
  }
  return sum;
}

function paeth(left: number, up: number, upLeft: number): number {
  const p = left + up - upLeft;
  const pa = Math.abs(p - left);
  const pb = Math.abs(p - up);
  const pc = Math.abs(p - upLeft);
  if (pa <= pb && pa <= pc) return left;
  return pb <= pc ? up : upLeft;
}

/**
 * Writes one RGB scanline into out as a filter type byte followed by the filtered bytes, choosing
 * the filter whose output has the smallest sum of absolute signed byte values, as libpng does.
 * out and the two scratch arrays must hold row.length + 1 bytes.
 */
export function filterScanline(
  row: Uint8Array,
  previous: Uint8Array,
  out: Uint8Array,
  scratch: [Uint8Array, Uint8Array],
): void {
  const length = row.length;
  const sub = scratch[0];
  const other = scratch[1];
  sub[0] = SUB;
  for (let i = 0; i < length; i++) {
    const left = i >= BYTES_PER_PIXEL ? row[i - BYTES_PER_PIXEL]! : 0;
    sub[i + 1] = row[i]! - left;
  }
  other[0] = UP;
  for (let i = 0; i < length; i++) other[i + 1] = row[i]! - previous[i]!;

  let bestType = NONE;
  let best = cost(row, 0);
  const subCost = cost(sub, 1);
  if (subCost < best) {
    best = subCost;
    bestType = SUB;
  }
  const upCost = cost(other, 1);
  if (upCost < best) {
    best = upCost;
    bestType = UP;
    out.set(other);
  }
  if (bestType === SUB) out.set(sub);

  other[0] = PAETH;
  for (let i = 0; i < length; i++) {
    const left = i >= BYTES_PER_PIXEL ? row[i - BYTES_PER_PIXEL]! : 0;
    const upLeft = i >= BYTES_PER_PIXEL ? previous[i - BYTES_PER_PIXEL]! : 0;
    other[i + 1] = row[i]! - paeth(left, previous[i]!, upLeft);
  }
  if (cost(other, 1) < best) {
    bestType = PAETH;
    out.set(other);
  }
  if (bestType === NONE) {
    out[0] = NONE;
    out.set(row, 1);
  }
}
