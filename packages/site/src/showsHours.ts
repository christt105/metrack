import type { TimeSpent } from '@metrack/domain';
import type { PublicEntry } from './PublicEntry.js';

/** Whether the item shows the time spent on it: games and books, whose figure is the one typed or synced, not a runtime estimate. */
export function showsHours(entry: PublicEntry): entry is PublicEntry & { timeSpent: TimeSpent } {
  return (
    (entry.kind === 'videogame' || entry.kind === 'book') &&
    entry.timeSpent !== null &&
    entry.timeSpent.minutes > 0
  );
}
