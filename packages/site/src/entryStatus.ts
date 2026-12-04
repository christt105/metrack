import { statusKey } from '@metrack/export';
import type { PublicEntry } from './PublicEntry.js';

const KNOWN = new Set(['finished', 'in_progress', 'paused', 'dropped', 'not_started']);

/** The status of an item as the public pages know it; a series without one counts as not started, anything else unknown as in progress. */
export function entryStatus(entry: PublicEntry): string {
  if (entry.status === null) return 'not_started';
  const key = statusKey(entry.status);
  return KNOWN.has(key) ? key : 'in_progress';
}
