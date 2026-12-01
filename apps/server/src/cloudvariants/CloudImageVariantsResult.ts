export interface CloudImageVariantsResult {
  /** Whether variants were written; false for a dry run. */
  applied: boolean;
  /** Images stored in the cloud. */
  total: number;
  /** Images with at least one planned variant missing. */
  incomplete: number;
  /** Variants missing across those images. */
  missingVariants: number;
  /** Size of the originals of the images that run reads, from the image rows. */
  originalBytes: number;
  /** Variants written. */
  generated: number;
  /** Their size. */
  variantBytes: number;
  /** Images that were left for the next run because of the limit per run. */
  deferred: number;
  /** Images whose original could not be read or whose variants could not be made or stored. */
  failed: number;
  durationMs: number;
}
