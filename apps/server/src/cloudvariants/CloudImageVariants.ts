import type { ImageVariantWidth } from '@metrack/domain';
import type { R2Client } from '../cloudbackup/R2Client.js';
import type { ImageStore } from '../images/ImageStore.js';
import { encodeImageVariant } from '../images/encodeImageVariant.js';
import { imageVariantName } from '../images/imageVariantName.js';
import { plannedVariantWidths } from '../images/plannedVariantWidths.js';
import type { StoredImage } from '../images/StoredImage.js';
import type { Logger } from '../notify/Logger.js';
import type { CloudImageVariantsResult } from './CloudImageVariantsResult.js';

/**
 * Makes the WebP variants (`<hash>.w<width>.webp`, see `plannedVariantWidths`) that the images of a store lack, or only
 * counts them. The bucket is listed once to know which variants exist, so a run with nothing to do reads no image.
 * The originals are never touched. An image that fails is logged and the rest go on; a failed one is tried again next run.
 */
export class CloudImageVariants {
  constructor(
    private readonly store: ImageStore,
    private readonly bucket: Pick<R2Client, 'list'>,
    private readonly maxImages: number,
    private readonly logger: Logger,
    private readonly now: () => number = () => Date.now(),
    private readonly encode: typeof encodeImageVariant = encodeImageVariant,
  ) {}

  async run(apply: boolean): Promise<CloudImageVariantsResult> {
    const started = this.now();
    const images = await this.store.list();
    const existing = new Set((await this.bucket.list()).map((object) => object.key));
    const work = images
      .map((image) => ({ image, missing: this.missing(image, existing) }))
      .filter((item) => item.missing.length > 0);
    const batch = work.slice(0, this.maxImages);
    const result: CloudImageVariantsResult = {
      applied: apply,
      total: images.length,
      incomplete: work.length,
      missingVariants: work.reduce((sum, item) => sum + item.missing.length, 0),
      originalBytes: batch.reduce((sum, item) => sum + item.image.byteSize, 0),
      generated: 0,
      variantBytes: 0,
      deferred: work.length - batch.length,
      failed: 0,
      durationMs: 0,
    };
    if (apply) {
      for (const { image, missing } of batch) await this.generate(image, missing, result);
    }
    result.durationMs = this.now() - started;
    return result;
  }

  private missing(image: StoredImage, existing: ReadonlySet<string>): ImageVariantWidth[] {
    return plannedVariantWidths(image).filter(
      (width) => !existing.has(imageVariantName(image.hash, width)),
    );
  }

  private async generate(
    image: StoredImage,
    widths: ImageVariantWidth[],
    result: CloudImageVariantsResult,
  ): Promise<void> {
    try {
      const original = await this.store.read(image);
      for (const width of widths) {
        const variant = await this.encode(original, width);
        await this.store.writeVariant(image, width, variant);
        result.generated += 1;
        result.variantBytes += variant.byteLength;
      }
    } catch (error) {
      result.failed += 1;
      this.logger.error(
        `cloud image variants: ${image.hash} failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
