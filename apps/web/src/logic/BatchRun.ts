import type { BatchProgress } from './BatchProgress';
import type { BatchRemainder } from './BatchRemainder';

/** What `runBatches` needs to send items to the server a few at a time. */
export interface BatchRun<Item, Outcome> {
  items: readonly Item[];
  batchSize: number;
  keyOf: (item: Item) => string;
  outcomeKey: (outcome: Outcome) => string;
  send: (batch: Item[]) => Promise<readonly Outcome[]>;
  /** Takes in the outcome of an item and answers what is left of it to send again, null when it is finished. */
  settle: (outcome: Outcome, item: Item) => BatchRemainder<Item> | null;
  /** How much of the progress an item stands for; 1 when not given. */
  weightOf?: (item: Item) => number;
  onProgress?: (progress: BatchProgress) => void;
}
