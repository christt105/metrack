import type { Logger } from '../notify/Logger.js';
import type { CloudClient } from './CloudClient.js';
import type { OperatorDeviceStore } from './OperatorDeviceStore.js';

/** Replaces the cached devices with the cloud's list. Keeps the cache when the cloud cannot be reached; never throws. */
export async function refreshOperatorDevices(
  cloud: CloudClient,
  store: OperatorDeviceStore,
  logger: Logger,
): Promise<void> {
  try {
    store.write(await cloud.operatorDevices());
  } catch (error) {
    logger.error(
      `operator devices: keeping the cached ones: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
