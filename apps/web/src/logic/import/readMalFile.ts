import { MalFormatError } from '@metrack/domain';
import { MAL_MAX_MEGABYTES } from './MAL_MAX_MEGABYTES';

const MEGABYTE = 1_000_000;

async function isGzip(file: Blob): Promise<boolean> {
  const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  return first === 0x1f && second === 0x8b;
}

async function readUpTo(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read().catch(() => {
      throw new MalFormatError('unreadable');
    });
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel().catch(() => {});
      throw new MalFormatError('too_large');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}

/**
 * The XML text of a MyAnimeList export, either as it is downloaded (gzip) or already unpacked. Unpacking stops as
 * soon as it passes the limit. Throws `MalFormatError` when the file is too large or cannot be unpacked.
 */
export async function readMalFile(file: Blob): Promise<string> {
  const packed = await isGzip(file);
  const allowed = packed ? MAL_MAX_MEGABYTES.packed : MAL_MAX_MEGABYTES.unpacked;
  if (file.size > allowed * MEGABYTE) throw new MalFormatError('too_large');
  const stream = packed
    ? file.stream().pipeThrough(new DecompressionStream('gzip'))
    : file.stream();
  const bytes = await readUpTo(stream, MAL_MAX_MEGABYTES.unpacked * MEGABYTE);
  return new TextDecoder().decode(bytes);
}
