import type { NextEpisodeGroup, NextEpisodeRow } from '@metrack/domain';
import type { NextSection } from './NextSection';

const ORDER: readonly NextEpisodeGroup[] = ['pinned', 'active', 'waiting', 'stale'];

/** The rows split by group in display order, leaving out the groups without rows. */
export function sectionNextRows(rows: readonly NextEpisodeRow[]): NextSection[] {
  return ORDER.map((group) => ({ group, rows: rows.filter((row) => row.group === group) })).filter(
    (section) => section.rows.length > 0,
  );
}
