/**
 * What one capped maintenance batch did: how many items it finished, whether more are waiting, and, for a job whose
 * items can take several batches, whether it moved forward without finishing any (set only then, so the caller keeps asking).
 */
export interface CatchUpBatch {
  processed: number;
  more: boolean;
  progressed?: boolean;
}
