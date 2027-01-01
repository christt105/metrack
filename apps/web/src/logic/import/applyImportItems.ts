import {
  IMPORT_APPLY_BATCH_SIZE,
  type ImportApplyResponse,
  type ImportItem,
  type ImportOutcome,
} from '@metrack/domain';
import type { BatchProgress } from '../BatchProgress';
import { runBatches } from '../runBatches';
import type { ImportTally } from './ImportTally';

function remainderOf(item: ImportItem, { pendingSeasons }: ImportOutcome): ImportItem {
  if (item.kind !== 'series' || !pendingSeasons) return item;
  return { ...item, seasons: item.seasons.filter(({ number }) => pendingSeasons.includes(number)) };
}

/**
 * Writes the chosen titles of a history, a few per request. A long series takes several: the seasons that did not fit
 * go in the next one. The progress counts movies and seasons.
 */
export async function applyImportItems(
  items: readonly ImportItem[],
  send: (batch: ImportItem[]) => Promise<ImportApplyResponse>,
  onProgress: (progress: BatchProgress) => void = () => {},
): Promise<ImportTally> {
  const tally: ImportTally = {
    titles: 0,
    added: 0,
    skipped: 0,
    rejected: 0,
    failed: [],
  };
  const added = new Map<string, number>();
  const failed = new Set<string>();
  const changed = new Set<string>();
  await runBatches<ImportItem, ImportOutcome>({
    items,
    batchSize: IMPORT_APPLY_BATCH_SIZE,
    keyOf: (item) => item.key,
    outcomeKey: (outcome) => outcome.key,
    send: async (batch) => (await send(batch)).outcomes,
    settle: (outcome, item) => {
      if (outcome.result === 'deferred') return { item, moved: false };
      tally.rejected += outcome.rejected;
      const total = (added.get(item.key) ?? 0) + outcome.added;
      added.set(item.key, total);
      if (outcome.changed) changed.add(item.key);
      if (outcome.result === 'failed' || outcome.error !== undefined) failed.add(item.key);
      if (outcome.result === 'partial') return { item: remainderOf(item, outcome), moved: true };
      tally.added += total;
      if (item.kind === 'game' && outcome.result === 'imported') tally.games = true;
      if (item.kind === 'book' && outcome.entryId !== undefined) {
        (tally.books ??= []).push(outcome.entryId);
      }
      const written = total > 0 || changed.has(item.key);
      if (written) tally.titles += 1;
      if (failed.has(item.key)) tally.failed.push(item.key);
      else if (!written) tally.skipped += 1;
      return null;
    },
    weightOf: (item) => (item.kind === 'series' ? item.seasons.length : 1),
    onProgress,
  });
  return tally;
}
