import sharp, { type Sharp } from 'sharp';
import { decodeBmp } from './decodeBmp.js';

const MAX_INPUT_PIXELS = 50_000_000;

/** Opens the bytes of an image for sharp, decoding BMP first since sharp cannot read it. Animation is kept. */
export function openSharpInput(bytes: Uint8Array): Sharp {
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    const bitmap = decodeBmp(bytes);
    return sharp(bitmap.pixels, {
      raw: { width: bitmap.width, height: bitmap.height, channels: 4 },
    });
  }
  return sharp(bytes, { animated: true, limitInputPixels: MAX_INPUT_PIXELS });
}
