import { R2Client } from '../cloudbackup/R2Client.js';
import { ImageStore } from '../images/ImageStore.js';
import type { Logger } from '../notify/Logger.js';
import { R2ObjectImageBlobStore } from '../cloudcleanup/R2ObjectImageBlobStore.js';
import { RestD1Database } from '../cloudcleanup/RestD1Database.js';
import { D1ImageRepository } from '../storage/d1/D1ImageRepository.js';
import { CloudImageVariants } from './CloudImageVariants.js';
import type { CloudImageVariantsConfig } from './CloudImageVariantsConfig.js';

const unavailable = async (): Promise<never> => {
  throw new Error('The cloud image variants do not add images');
};

/** Builds the generator the settings describe: the Worker's image store over D1's REST API and R2's S3 API. */
export function createCloudImageVariants(
  config: CloudImageVariantsConfig,
  logger: Logger,
  fetchFn: typeof fetch = fetch,
): CloudImageVariants {
  const client = new R2Client(config.r2, fetchFn);
  const store = new ImageStore(
    new D1ImageRepository(new RestD1Database(config.d1, fetchFn)),
    new R2ObjectImageBlobStore(client),
    fetchFn,
    () => new Date(),
    { encoder: { encode: unavailable }, urlGuard: { check: unavailable } },
  );
  return new CloudImageVariants(store, client, config.maxImages, logger);
}
