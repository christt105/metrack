const PAETH = 4;
const BYTES_PER_PIXEL = 3;

function paeth(left: number, up: number, upLeft: number): number {
  const p = left + up - upLeft;
  const pa = Math.abs(p - left);
  const pb = Math.abs(p - up);
  const pc = Math.abs(p - upLeft);
  if (pa <= pb && pa <= pc) return left;
  return pb <= pc ? up : upLeft;
}

/**
 * Writes one RGB scanline into out as the Paeth filter type byte followed by the filtered bytes.
 * out must hold row.length + 1 bytes.
 */
export function filterScanline(row: Uint8Array, previous: Uint8Array, out: Uint8Array): void {
  out[0] = PAETH;
  for (let i = 0; i < row.length; i++) {
    const left = i >= BYTES_PER_PIXEL ? row[i - BYTES_PER_PIXEL]! : 0;
    const upLeft = i >= BYTES_PER_PIXEL ? previous[i - BYTES_PER_PIXEL]! : 0;
    out[i + 1] = row[i]! - paeth(left, previous[i]!, upLeft);
  }
}
