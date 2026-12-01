import type { D1ExportConfig } from '../cloudbackup/D1ExportConfig.js';
import type { R2Config } from '../cloudbackup/R2Config.js';

export interface CloudImageVariantsConfig {
  d1: D1ExportConfig;
  /** The bucket of the images; its credential must be allowed to write objects. */
  r2: R2Config;
  /** The most images one run generates variants for; the rest wait for the next run. */
  maxImages: number;
}
