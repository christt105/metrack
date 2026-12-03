import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { crc32 } from '../client/png/crc32.js';
import { PngEncoder } from '../client/png/PngEncoder.js';

interface Decoded {
  width: number;
  height: number;
  colorType: number;
  bitDepth: number;
  chunks: string[];
  rgb: Uint8Array;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

async function decode(blob: Blob): Promise<Decoded> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  expect(Array.from(bytes.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(bytes.buffer);
  const chunks: string[] = [];
  const idat: Uint8Array[] = [];
  let header = new Uint8Array(0);
  let offset = 8;
  while (offset < bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    expect(view.getUint32(offset + 8 + length)).toBe(
      crc32(bytes.subarray(offset + 4, offset + 8), data),
    );
    chunks.push(type);
    if (type === 'IHDR') header = data;
    if (type === 'IDAT') idat.push(data);
    offset += 12 + length;
  }
  const head = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const width = head.getUint32(0);
  const height = head.getUint32(4);
  const raw = new Uint8Array(inflateSync(Buffer.concat(idat)));
  const stride = width * 3;
  expect(raw.length).toBe((stride + 1) * height);
  const rgb = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const type = raw[y * (stride + 1)]!;
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x]!;
      const left = x >= 3 ? rgb[y * stride + x - 3]! : 0;
      const up = y > 0 ? rgb[(y - 1) * stride + x]! : 0;
      const upLeft = x >= 3 && y > 0 ? rgb[(y - 1) * stride + x - 3]! : 0;
      const predictor = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][type]!;
      rgb[y * stride + x] = (value + predictor) & 255;
    }
  }
  return {
    width,
    height,
    colorType: header[9]!,
    bitDepth: header[8]!,
    chunks,
    rgb,
  };
}

function image(width: number, height: number, pixel: (x: number, y: number, c: number) => number) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 3; c++) rgba[(y * width + x) * 4 + c] = pixel(x, y, c);
      rgba[(y * width + x) * 4 + 3] = 255;
    }
  }
  return rgba;
}

function rgbOf(rgba: Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array((rgba.length / 4) * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) out.set(rgba.subarray(i, i + 3), j);
  return out;
}

async function encode(rgba: Uint8ClampedArray, width: number, height: number, split: number[]) {
  const encoder = new PngEncoder(width, height);
  let row = 0;
  for (const rows of split) {
    await encoder.addRows(rgba.subarray(row * width * 4, (row + rows) * width * 4), rows);
    row += rows;
  }
  return encoder.finish();
}

describe('crc32', () => {
  it('matches the standard check value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('chains several parts like one', () => {
    const bytes = new TextEncoder().encode('123456789');
    expect(crc32(bytes.subarray(0, 4), bytes.subarray(4))).toBe(0xcbf43926);
  });
});

describe('PngEncoder', () => {
  it('writes an 8-bit RGB PNG with valid chunk CRCs', async () => {
    const rgba = image(7, 5, (x, y, c) => (x * 31 + y * 17 + c * 5) & 255);
    const png = await decode(await encode(rgba, 7, 5, [5]));
    expect(png.width).toBe(7);
    expect(png.height).toBe(5);
    expect(png.bitDepth).toBe(8);
    expect(png.colorType).toBe(2);
    expect(png.chunks[0]).toBe('IHDR');
    expect(png.chunks.at(-1)).toBe('IEND');
    expect(png.chunks).toContain('IDAT');
  });

  it('reproduces random pixels across uneven row batches and odd widths', async () => {
    let seed = 12345;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed >>> 24;
    };
    const width = 301;
    const height = 37;
    const rgba = image(width, height, () => random());
    const blob = await encode(rgba, width, height, [1, 10, 4, 22]);
    const png = await decode(blob);
    expect(png.rgb).toEqual(rgbOf(rgba));
  });

  it('reproduces flat and gradient images and compresses the flat one', async () => {
    const flat = image(400, 300, () => 31);
    const flatBlob = await encode(flat, 400, 300, [300]);
    expect((await decode(flatBlob)).rgb).toEqual(rgbOf(flat));
    expect(flatBlob.size).toBeLessThan(2000);
    const gradient = image(256, 64, (x, y, c) => (x + y * 3 + c * 40) & 255);
    expect((await decode(await encode(gradient, 256, 64, [32, 32]))).rgb).toEqual(rgbOf(gradient));
  });

  it('writes several IDAT chunks for incompressible data', async () => {
    let seed = 7;
    const rgba = image(512, 512, () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed >>> 24;
    });
    const png = await decode(await encode(rgba, 512, 512, Array(16).fill(32)));
    expect(png.chunks.filter((type) => type === 'IDAT').length).toBeGreaterThan(1);
    expect(png.rgb).toEqual(rgbOf(rgba));
  });

  it('handles a single pixel and rejects a wrong row count', async () => {
    const one = image(1, 1, (_x, _y, c) => c * 100);
    expect((await decode(await encode(one, 1, 1, [1]))).rgb).toEqual(Uint8Array.of(0, 100, 200));
    const encoder = new PngEncoder(2, 2);
    await expect(encoder.addRows(new Uint8Array(24), 3)).rejects.toThrow();
    await expect(encoder.finish()).rejects.toThrow();
  });
});
