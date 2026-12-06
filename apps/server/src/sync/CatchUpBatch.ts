/** What one capped maintenance batch did: how many items it handled and whether more are waiting. */
export interface CatchUpBatch {
  processed: number;
  more: boolean;
}
