import type { NextEpisodeGroup } from '../api/NextEpisodeGroup.js';
import type { NextEpisodeRow } from '../api/NextEpisodeRow.js';

const ORDER: Record<NextEpisodeGroup, number> = { pinned: 0, active: 1, waiting: 2, stale: 3 };

function descending(a: string | null, b: string | null): number {
  const left = a ?? '';
  const right = b ?? '';
  return left < right ? 1 : left > right ? -1 : 0;
}

function compare(a: NextEpisodeRow, b: NextEpisodeRow): number {
  const group = ORDER[a.group] - ORDER[b.group];
  if (group !== 0) return group;
  if (a.group === 'waiting') {
    const left = a.airsOn ?? '9999-12-31';
    const right = b.airsOn ?? '9999-12-31';
    if (left !== right) return left < right ? -1 : 1;
  }
  return descending(a.activityOn, b.activityOn) || descending(a.lastActivityAt, b.lastActivityAt);
}

/** The rows by group (pinned, active, waiting, stale), each by activity date descending, the waiting ones by `airsOn` ascending. */
export function sortNextRows(rows: readonly NextEpisodeRow[]): NextEpisodeRow[] {
  return [...rows].sort(compare);
}
