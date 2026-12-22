import type { R2Metadata } from './R2Metadata.js';

/** An object read from R2. */
export interface R2Body extends R2Metadata {
  arrayBuffer(): Promise<ArrayBuffer>;
}
