import type { BatchRun } from './BatchRun';

/** How many requests in a row may leave the progress where it was, as when a long season is read in parts. */
const MAX_STILL_REQUESTS = 100;

/**
 * Sends items in batches and keeps going until every one is finished. The server may leave part of a batch undone to
 * stay inside its limits; that goes first in the next request. A request that fails stops the run, and what was
 * written before it stays written.
 */
export async function runBatches<Item, Outcome>(run: BatchRun<Item, Outcome>): Promise<void> {
  const weightOf = run.weightOf ?? (() => 1);
  const left = (items: readonly Item[]) => items.reduce((sum, item) => sum + weightOf(item), 0);
  const queue = [...run.items];
  const total = left(queue);
  let done = 0;
  let still = 0;
  run.onProgress?.({ done, total });
  while (queue.length > 0) {
    const batch = queue.splice(0, run.batchSize);
    const pending = new Map(batch.map((item) => [run.keyOf(item), item]));
    const again: Item[] = [];
    let moved = false;
    for (const outcome of await run.send(batch)) {
      const key = run.outcomeKey(outcome);
      const item = pending.get(key);
      if (item === undefined) continue;
      pending.delete(key);
      const rest = run.settle(outcome, item);
      if (rest) again.push(rest.item);
      if (!rest || rest.moved) moved = true;
    }
    queue.unshift(...again, ...pending.values());
    const now = total - left(queue);
    still = now > done ? 0 : still + 1;
    if (!moved || still > MAX_STILL_REQUESTS) {
      throw new Error('The server made no progress on this import');
    }
    done = now;
    run.onProgress?.({ done, total });
  }
}
