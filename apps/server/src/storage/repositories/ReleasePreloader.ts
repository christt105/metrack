import type { ReleasePreload } from './ReleasePreload.js';

export interface ReleasePreloader {
  /** Reads, for the user in scope, everything a release check of these series needs from the database, in one round trip. */
  load(seriesIds: readonly number[]): Promise<ReleasePreload>;
}
