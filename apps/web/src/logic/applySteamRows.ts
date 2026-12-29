import {
  STEAM_APPLY_BATCH_SIZE,
  type SteamApplyOutcome,
  type SteamApplyResponse,
} from '@metrack/domain';
import type { BatchProgress } from './BatchProgress';
import { runBatches } from './runBatches';
import type { SteamApplyTally } from './SteamApplyTally';

/** Imports the chosen Steam app ids in batches, sending the deferred ones again until every one has an outcome. */
export async function applySteamRows(
  appIds: readonly string[],
  send: (batch: string[]) => Promise<SteamApplyResponse>,
  onProgress: (progress: BatchProgress) => void = () => {},
): Promise<SteamApplyTally> {
  const tally: SteamApplyTally = { updated: 0, imported: 0, skipped: 0, failed: [] };
  await runBatches<string, SteamApplyOutcome>({
    items: [...new Set(appIds)],
    batchSize: STEAM_APPLY_BATCH_SIZE,
    keyOf: (appId) => appId,
    outcomeKey: (outcome) => outcome.appId,
    send: async (batch) => (await send(batch)).outcomes,
    settle: (outcome, appId) => {
      if (outcome.result === 'deferred') return { item: appId, moved: false };
      if (outcome.result === 'failed') tally.failed.push(outcome);
      else tally[outcome.result] += 1;
      return null;
    },
    onProgress,
  });
  return tally;
}
