import type { Viewing } from '@metrack/domain';

/** An entry with a date in the asked days. `version` changes whenever its dates do. */
export interface DatedEntry {
  id: number;
  version: string | number;
  finishedAt: string | null;
  rewatches: Viewing[];
}
