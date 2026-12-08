import type { Pool } from 'pg';
import type { FetchFn } from '../http/FetchFn.js';
import type { MetadataCache } from '../metadata/MetadataCache.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import type { TransactionRunner } from '../storage/repositories/TransactionRunner.js';
import { createSyncSources } from './createSyncSources.js';
import { SyncApplier } from './SyncApplier.js';
import type { SyncConfig } from './SyncConfig.js';
import { SyncService, type SyncServiceOptions } from './SyncService.js';
import type { SyncTargets } from './SyncTargets.js';

/**
 * Wires the real Jellyfin API and the Jellystat database (`pool`, see `openJellystatPool`) for one Jellyfin account.
 * With TMDB, series Jellyfin only knows by their TheTVDB id are paired through TMDB, and created titles get their
 * metadata and artwork. `notifyPending` tells the user in scope which titles the sync left pending review.
 */
export function createSyncService(
  config: SyncConfig,
  jellyfinUser: string,
  pool: Pool,
  transactions: TransactionRunner,
  targets: SyncTargets,
  tmdb?: { client: TmdbClient; metadata: MetadataCache },
  fetchFn: FetchFn = fetch,
  dataDir?: string,
  notifyPending?: SyncServiceOptions['notifyPending'],
): SyncService {
  const { library, playback, indexes } = createSyncSources(
    config,
    jellyfinUser,
    pool,
    tmdb?.client,
    fetchFn,
    dataDir,
  );
  return new SyncService(
    library,
    playback,
    indexes,
    targets,
    new SyncApplier(transactions, targets),
    {
      timeZone: config.timeZone,
      refreshCreated:
        tmdb && ((ref) => tmdb.metadata.refresh(ref.type, ref.id, true, { pinStored: false })),
      ...(notifyPending ? { notifyPending } : {}),
    },
  );
}
