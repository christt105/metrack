import { crc32 } from './crc32.js';
import { filterScanline } from './filterScanline.js';

const SIGNATURE: Uint8Array<ArrayBuffer> = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
const CHANNELS = 3;

function chunk(type: string, data: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer>[] {
  const head = new Uint8Array(8);
  const view = new DataView(head.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) head[4 + i] = type.charCodeAt(i);
  const tail = new Uint8Array(4);
  new DataView(tail.buffer).setUint32(0, crc32(head.subarray(4), data));
  return [head, data, tail];
}

/**
 * Builds an opaque 8-bit RGB PNG from rows of RGBA pixels without holding the raw image in memory:
 * each row is filtered, deflated by a CompressionStream and appended as IDAT chunks.
 */
export class PngEncoder {
  private readonly parts: Uint8Array<ArrayBuffer>[] = [];
  private readonly writer: WritableStreamDefaultWriter<Uint8Array<ArrayBuffer>>;
  private readonly pump: Promise<void>;
  private readonly rowBytes: number;
  private current: Uint8Array;
  private previous: Uint8Array;
  private readonly scratch: [Uint8Array, Uint8Array];
  private rowsLeft: number;

  constructor(
    private readonly width: number,
    private readonly height: number,
  ) {
    this.rowBytes = width * CHANNELS;
    this.rowsLeft = height;
    this.current = new Uint8Array(this.rowBytes);
    this.previous = new Uint8Array(this.rowBytes);
    this.scratch = [new Uint8Array(this.rowBytes + 1), new Uint8Array(this.rowBytes + 1)];
    const header = new Uint8Array(13);
    const view = new DataView(header.buffer);
    view.setUint32(0, width);
    view.setUint32(4, height);
    header[8] = 8;
    header[9] = 2;
    this.parts.push(SIGNATURE, ...chunk('IHDR', header));
    const stream = new CompressionStream('deflate');
    this.writer = stream.writable.getWriter();
    const reader = stream.readable.getReader();
    this.pump = (async () => {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        if (value.length > 0) this.parts.push(...chunk('IDAT', value));
      }
    })();
  }

  /** Appends rows scanlines taken from rgba, which holds width * 4 bytes per row. */
  async addRows(rgba: Uint8Array | Uint8ClampedArray, rows: number): Promise<void> {
    if (rows > this.rowsLeft) throw new Error('more rows than the image height');
    const stride = this.rowBytes + 1;
    const filtered = new Uint8Array(stride * rows);
    const out = new Uint8Array(stride);
    for (let y = 0; y < rows; y++) {
      let source = y * this.width * 4;
      for (let i = 0; i < this.rowBytes; i += CHANNELS) {
        this.current[i] = rgba[source]!;
        this.current[i + 1] = rgba[source + 1]!;
        this.current[i + 2] = rgba[source + 2]!;
        source += 4;
      }
      filterScanline(this.current, this.previous, out, this.scratch);
      filtered.set(out, y * stride);
      const swap = this.previous;
      this.previous = this.current;
      this.current = swap;
    }
    this.rowsLeft -= rows;
    await this.writer.write(filtered);
  }

  /** Ends the stream and returns the finished PNG. */
  async finish(): Promise<Blob> {
    if (this.rowsLeft !== 0) throw new Error('fewer rows than the image height');
    await this.writer.close();
    await this.pump;
    this.parts.push(...chunk('IEND', new Uint8Array(0)));
    return new Blob(this.parts, { type: 'image/png' });
  }
}
