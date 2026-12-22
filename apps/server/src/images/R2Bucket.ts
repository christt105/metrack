import type { R2Body } from './R2Body.js';
import type { R2Metadata } from './R2Metadata.js';

/** The part of a Cloudflare R2 bucket binding the image store uses; satisfied by `R2Bucket` and by Miniflare's. */
export interface R2Bucket {
  get(key: string): Promise<R2Body | null>;
  put(
    key: string,
    value: Uint8Array,
    options?: { customMetadata: Record<string, string>; onlyIf: Headers },
  ): Promise<unknown>;
  head(key: string): Promise<R2Metadata | null>;
  delete(key: string): Promise<void>;
}
