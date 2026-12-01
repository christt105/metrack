import type { CloudImageVariantsResult } from './CloudImageVariantsResult.js';

const mib = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;

/** A one-line summary of a run, for the log and the command line. */
export function formatCloudImageVariantsResult(result: CloudImageVariantsResult): string {
  const found = `${result.incomplete} of ${result.total} image(s) lack variants (${result.missingVariants} variant(s), reading ${mib(result.originalBytes)} of originals)`;
  const outcome = result.applied
    ? `${result.generated} written (${mib(result.variantBytes)}), ${result.failed} failed`
    : 'dry run, nothing written';
  const deferred = result.deferred > 0 ? `, ${result.deferred} left for the next run` : '';
  return `cloud image variants: ${found}, ${outcome}${deferred}, ${(result.durationMs / 1000).toFixed(1)} s`;
}
