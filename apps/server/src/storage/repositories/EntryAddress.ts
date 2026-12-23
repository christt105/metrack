import type { ActivityCollection } from '@metrack/domain';

/** An entry of someone's library as others reach it. */
export interface EntryAddress {
  handle: string;
  collection: ActivityCollection;
  itemId: number;
}
