import type { CloudBackupConfig } from '../cloudbackup/CloudBackupConfig.js';
import type { CloudImageVariantsConfig } from './CloudImageVariantsConfig.js';

const DEFAULT_MAX_IMAGES = 1000;

/**
 * The image variants settings: the cloud backup's D1 and R2 access plus the limit of one run. Undefined when the
 * backup does not copy the images (no bucket), since the variants need the same bucket access.
 */
export function loadCloudImageVariantsConfig(
  env: Record<string, string | undefined>,
  backup: CloudBackupConfig | undefined,
): CloudImageVariantsConfig | undefined {
  if (!backup?.r2) return undefined;
  const maxImages = Number(env.CLOUD_IMAGE_VARIANTS_MAX || DEFAULT_MAX_IMAGES);
  if (!Number.isInteger(maxImages) || maxImages < 1) {
    throw new Error(`Invalid CLOUD_IMAGE_VARIANTS_MAX: ${env.CLOUD_IMAGE_VARIANTS_MAX}`);
  }
  return { d1: backup.d1, r2: backup.r2, maxImages };
}
