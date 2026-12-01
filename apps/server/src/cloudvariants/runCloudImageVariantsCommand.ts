import type { Logger } from '../notify/Logger.js';
import type { CloudImageVariantsConfig } from './CloudImageVariantsConfig.js';
import { createCloudImageVariants } from './createCloudImageVariants.js';
import { formatCloudImageVariantsResult } from './formatCloudImageVariantsResult.js';

/** Runs the cloud image variants once. Without `apply` it only counts what is missing and writes nothing. Returns the text to print. */
export async function runCloudImageVariantsCommand(
  config: CloudImageVariantsConfig,
  apply: boolean,
  logger: Logger,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const result = await createCloudImageVariants(config, logger, fetchFn).run(apply);
  return formatCloudImageVariantsResult(result);
}
