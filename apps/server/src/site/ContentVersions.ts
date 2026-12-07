import type { LibraryVersion } from './LibraryVersion.js';

/**
 * A counter per user that grows whenever anything a public page or the library list shows of that user's data may
 * have changed. Every writer must bump it: the API through `bumpContentVersionOnWrite`, and any job that writes
 * outside a request (sync, imports). Changes to shared catalog rows are counted apart, by the catalog version that
 * the catalog repositories raise themselves.
 */
export interface ContentVersions {
  bump(userId: number): Promise<void>;
  /** The counter as it is now. */
  current(userId: number): Promise<number>;
  /** The user's counter and the catalog version in one read, which together change whenever the user's list may. */
  library(userId: number): Promise<LibraryVersion>;
}
